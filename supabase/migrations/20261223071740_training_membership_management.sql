begin;
create table public.booking_day_windows (
  id uuid primary key default gen_random_uuid(),season_booking_id uuid not null references public.season_bookings(id),
  valid_from date not null,days text[] not null,actor_id uuid not null,created_at timestamptz not null default now(),
  unique(season_booking_id,valid_from)
);
create table public.booking_access_blocks (
  id uuid primary key default gen_random_uuid(),season_booking_id uuid not null references public.season_bookings(id),
  valid_from date not null,valid_until date,reason text not null,source text not null,active boolean not null default true,
  created_at timestamptz not null default now(),check(valid_until is null or valid_until>=valid_from),
  unique(season_booking_id,valid_from,source)
);
create index booking_access_blocks_booking_idx on public.booking_access_blocks(season_booking_id);
create function public.training_can_access_location(target_location uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.current_user_role()='admin' or exists(select 1 from public.courses c where c.location_id=target_location and public.user_owns_course(c.id))
$$;
create function public.training_can_access_membership(target_membership uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.current_user_role()='admin' or exists(select 1 from public.wix_memberships m join public.courses c on c.location_id=m.location_id
   and c.weekday=any(m.days||coalesce(m.next_days,'{}')) where m.id=target_membership and public.user_owns_course(c.id))
$$;
create policy location_trainer_read on public.training_locations for select to authenticated using(public.training_can_access_location(id));
create policy season_location_trainer_read on public.season_locations for select to authenticated using(public.training_can_access_location(location_id));
create policy membership_trainer_read on public.wix_memberships for select to authenticated using(public.training_can_access_membership(id));
create policy entitlement_trainer_read on public.wix_period_entitlements for select to authenticated using(public.user_can_access_season_booking(season_booking_id));
create policy reservation_trainer_read on public.member_season_reservations for select to authenticated using(public.training_can_access_membership(membership_id));
do $$ declare t text;begin
 foreach t in array array['booking_day_windows','booking_access_blocks'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from anon,authenticated',t);
   execute format('grant select on public.%I to authenticated',t);
   execute format('grant select,insert,update on public.%I to service_role',t);
   execute format('create policy booking_scope_read on public.%I for select to authenticated using(public.user_can_access_season_booking(season_booking_id))',t);
 end loop;
end $$;

create function public.training_session_occupied(target_session uuid) returns integer language plpgsql stable security definer set search_path='' as $$
declare s public.attendance_sessions;result integer;
begin
 select * into strict s from public.attendance_sessions where id=target_session;
 if public.current_user_role()<>'admin' and not public.user_owns_course(s.course_id) then raise exception 'Kein Zugriff auf diesen Kurs.';end if;
 with enrolled as (
  select p.id from public.participants p left join public.season_bookings b on b.id=p.season_booking_id
   join public.courses c on c.id=p.course_id
   where p.course_id=s.course_id and p.season_id=s.season_id and (b.start_date is null or b.start_date<=s.session_date)
   and (not exists(select 1 from public.booking_day_windows w where w.season_booking_id=b.id)
     or c.weekday=any(coalesce((select w.days from public.booking_day_windows w where w.season_booking_id=b.id and w.valid_from<=s.session_date order by w.valid_from desc limit 1),b.selected_days)))
   and not exists(select 1 from public.booking_access_blocks x where x.season_booking_id=b.id and x.active and s.session_date>=x.valid_from and (x.valid_until is null or s.session_date<=x.valid_until))
   and not exists(select 1 from public.session_overrides o where o.source_session_id=s.id and o.participant_id=p.id)
  union select o.participant_id from public.session_overrides o where o.target_session_id=s.id
 ), actual as (
  select e.id::text key from enrolled e where not exists(select 1 from public.beat_out_entries bo where bo.participant_id=e.id and bo.session_id=s.id)
    and not exists(select 1 from public.session_exclusions x where x.participant_id=e.id and x.session_id=s.id)
  union select 'trial:'||t.id from public.trial_requests t where t.attendance_session_id=s.id and t.status not in ('abgesagt','konvertiert') and t.converted_participant_id is null
  union select 'single:'||d.id from public.drop_in_bookings d where d.attendance_session_id=s.id and d.status<>'abgesagt' and d.archived_at is null
  union select 'reservation:'||r.membership_id from public.member_season_reservations r join public.courses c on c.location_id=r.location_id and c.weekday=any(r.days)
    where c.id=s.course_id and r.season_id=s.season_id and r.status in ('reserved','payment_pending') and r.season_booking_id is null
 ) select count(*) into result from actual;
 return result;
end $$;

create function public.training_change_days(target_booking uuid,target_membership uuid,new_days text[],change_scope text,effective_on date,
  allow_overbooking boolean default false,preview_only boolean default true) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.season_bookings;m public.wix_memberships;loc uuid;pkg text;expected integer;chosen uuid[];warnings jsonb:='[]';s record;capacity integer;used integer;held boolean;actor uuid:=auth.uid();
begin
 if public.current_user_role() not in ('admin','trainer') or actor is null then raise exception 'Anmeldung als Admin oder Trainer erforderlich.';end if;
 if change_scope not in ('season','next') then raise exception 'Unbekannter Änderungsumfang.';end if;
 if change_scope='next' then
  select * into strict m from public.wix_memberships where id=target_membership;
  loc:=m.location_id;pkg:=m.package_type;
 else
  select * into strict b from public.season_bookings where id=target_booking;
  select min(c.location_id::text)::uuid into loc from public.participants p join public.courses c on c.id=p.course_id where p.season_booking_id=b.id;
  pkg:=b.package_type;
  if effective_on<(now() at time zone 'Europe/Berlin')::date then raise exception 'Historische Termine dürfen nicht rückwirkend verändert werden.';end if;
  if not exists(select 1 from public.seasons where id=b.season_id and effective_on between start_date and end_date) then raise exception 'Änderungsdatum liegt außerhalb der Season.';end if;
 end if;
 expected:=case pkg when '1x TRAIN' then 1 when '2x BEAT' then 2 when '3x REPEAT' then 3 else 0 end;
 if loc is null or new_days is null or cardinality(new_days)<>expected or (select count(distinct d) from unnest(new_days) d)<>expected
   or not new_days<@array['Montag','Mittwoch','Samstag']::text[] then raise exception 'Paket, Standort oder Trainingstage ungültig.';end if;
 select array_agg(c.id) into chosen from public.courses c where c.location_id=loc and c.weekday=any(new_days);
 if coalesce(cardinality(chosen),0)<>expected then raise exception 'Kurstage am Standort sind nicht eindeutig konfiguriert.';end if;
 if public.current_user_role()<>'admin' and (
  exists(select 1 from public.courses c where c.id=any(chosen) and not public.user_owns_course(c.id))
  or (change_scope='season' and exists(select 1 from public.participants p where p.season_booking_id=b.id and not public.user_owns_course(p.course_id)))
  or (change_scope='next' and exists(select 1 from public.courses c where c.location_id=loc and c.weekday=any(m.days) and not public.user_owns_course(c.id)))
 ) then raise exception 'Änderung ist nur für eigene Ausgangs- und Zielkurse erlaubt.';end if;
 perform pg_advisory_xact_lock(hashtextextended('training:'||loc::text,0));
 for s in select a.*,c.weekday,coalesce(c.capacity_override,l.capacity) max_capacity from public.attendance_sessions a join public.courses c on c.id=a.course_id join public.training_locations l on l.id=c.location_id
   where a.course_id=any(chosen) and ((change_scope='season' and a.season_id=b.season_id and a.session_date>=effective_on)
    or (change_scope='next' and exists(select 1 from public.seasons se join public.season_locations sl on sl.season_id=se.id where se.id=a.season_id and sl.location_id=loc and se.start_date>m.period_start and se.status not in ('closed','abgeschlossen') and (m.effective_end is null or se.start_date<=m.effective_end)))) loop
   used:=public.training_session_occupied(s.id);
   held:=case when change_scope='next' then exists(select 1 from public.member_season_reservations r where r.membership_id=m.id and r.season_id=s.season_id and s.weekday=any(r.days) and r.status in ('reserved','payment_pending'))
     else s.weekday=any(coalesce((select w.days from public.booking_day_windows w where w.season_booking_id=b.id and w.valid_from<=s.session_date order by valid_from desc limit 1),b.selected_days)) end;
   if used+(case when held then 0 else 1 end)>s.max_capacity then warnings:=warnings||jsonb_build_array(jsonb_build_object('session_id',s.id,'date',s.session_date,'day',s.weekday,'occupied',used,'capacity',s.max_capacity));end if;
 end loop;
 if preview_only then return jsonb_build_object('status','preview','warnings',warnings,'days',new_days);end if;
 if jsonb_array_length(warnings)>0 and not allow_overbooking then raise exception 'Überbuchung: Kapazitätswarnung vor dem Speichern ausdrücklich bestätigen.';end if;
 if change_scope='next' then
   update public.wix_memberships set next_days=new_days where id=m.id;
   perform public.refresh_member_reservations(loc);
 else
   insert into public.booking_day_windows(season_booking_id,valid_from,days,actor_id) values(b.id,effective_on,new_days,actor)
     on conflict(season_booking_id,valid_from) do update set days=excluded.days,actor_id=excluded.actor_id,created_at=now();
   insert into public.participants(course_id,season_id,season_booking_id,full_name,phone)
     select c,b.season_id,b.id,b.full_name,b.phone from unnest(chosen) c where not exists(select 1 from public.participants p where p.course_id=c and p.season_booking_id=b.id);
 end if;
 insert into public.wix_plan_audit(site_id,order_id,actor_id,action,detail)
   select coalesce(m.site_id,r.site_id),m.order_id,actor,'training_days',jsonb_build_object('booking_id',b.id,'membership_id',m.id,'scope',change_scope,'from',effective_on,'days',new_days,'warnings',warnings)
   from (select site_id from public.wix_plan_rules where location_id=loc order by created_at limit 1) r;
 return jsonb_build_object('status','saved','message','Trainingstage gespeichert. Historische Anwesenheiten bleiben unverändert.','warnings',warnings);
end $$;

create function public.refresh_changed_season_members() returns trigger language plpgsql security definer set search_path='' as $$
declare loc uuid;begin
 for loc in select location_id from public.season_locations where season_id=new.id loop perform public.refresh_member_reservations(loc);end loop;
 return new;
end $$;
create trigger member_refresh_season_dates after update of start_date,end_date,status on public.seasons for each row execute function public.refresh_changed_season_members();
revoke all on function public.training_can_access_location(uuid),public.training_can_access_membership(uuid),public.training_session_occupied(uuid),public.training_change_days(uuid,uuid,text[],text,date,boolean,boolean),public.refresh_changed_season_members() from public,anon,authenticated;
grant execute on function public.training_can_access_location(uuid),public.training_can_access_membership(uuid),public.training_session_occupied(uuid),public.training_change_days(uuid,uuid,text[],text,date,boolean,boolean) to authenticated;
revoke execute on function public.wix_change_next_days(uuid,text[],uuid) from service_role;
create function public.wix_update_membership_access(snapshot jsonb) returns void language plpgsql set search_path='' as $$
declare m public.wix_memberships;state text:=snapshot->>'status';today date:=(now() at time zone 'Europe/Berlin')::date;
  cutoff date;booking uuid;contract_end date:=(snapshot->>'effective_end')::date;
begin
 perform pg_advisory_xact_lock(hashtextextended((snapshot->>'site_id')||(snapshot->>'order_id'),0));
 select * into m from public.wix_memberships where site_id=(snapshot->>'site_id')::uuid and order_id=(snapshot->>'order_id')::uuid for update;
 if not found or m.source_updated_at>(snapshot->>'source_updated_at')::timestamptz then return;end if;
 if state not in ('active','paused','ended','cancel_at_end') then raise exception 'Unbekannter Vertragsstatus.';end if;
 if coalesce((snapshot->>'refunded')::boolean,false) then state:='review';end if;
 update public.wix_memberships set status=case when state='active' and m.status<>'paused' then m.status
   when state='active' and not exists(select 1 from public.wix_payment_evidence e where e.site_id=m.site_id and e.order_id=m.order_id and e.period_start=m.period_start and e.status in ('paid','free')) then 'pending_payment'
   else state end,effective_end=contract_end,canceled_at=case when state in ('ended','cancel_at_end') then coalesce((snapshot->>'requested_at')::timestamptz,m.canceled_at,now()) else m.canceled_at end,
   source_updated_at=(snapshot->>'source_updated_at')::timestamptz where id=m.id;
 if state in ('paused','ended','cancel_at_end','review') then
  cutoff:=case when state='cancel_at_end' then contract_end+1
    when state='ended' and not coalesce((snapshot->>'immediate')::boolean,false) and contract_end is not null then greatest(today,contract_end+1) else today end;
  if cutoff is null then
    update public.wix_memberships set status='review' where id=m.id;
    insert into public.wix_plan_audit(site_id,order_id,action,detail) values(m.site_id,m.order_id,'contract_review',jsonb_build_object('reason','Wirksames Vertragsende fehlt.'));
  else
    for booking in select season_booking_id from public.wix_period_entitlements where membership_id=m.id and season_booking_id is not null loop
      insert into public.booking_access_blocks(season_booking_id,valid_from,reason,source)
        values(booking,cutoff,state,'contract') on conflict(season_booking_id,valid_from,source) do update set active=true,valid_until=null,reason=excluded.reason;
    end loop;
  end if;
 elsif state='active' then
  update public.booking_access_blocks x set active=false where x.source='contract' and x.valid_from>=today
    and exists(select 1 from public.wix_period_entitlements e where e.membership_id=m.id and e.season_booking_id=x.season_booking_id);
  update public.booking_access_blocks x set valid_until=today-1 where x.source='contract' and x.valid_from<today and x.valid_until is null
    and exists(select 1 from public.wix_period_entitlements e where e.membership_id=m.id and e.season_booking_id=x.season_booking_id);
 end if;
 perform public.refresh_member_reservations(m.location_id);
 insert into public.wix_plan_audit(site_id,order_id,action,detail) values(m.site_id,m.order_id,'contract_status',snapshot);
end $$;
revoke all on function public.wix_update_membership_access(jsonb) from public,anon,authenticated;
grant execute on function public.wix_update_membership_access(jsonb) to service_role;
commit;
