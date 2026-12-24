-- REVIEW/PREVIEW ONLY. No historical mapping or customer data is seeded.
begin;
create table public.training_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 120),
  capacity integer not null check (capacity > 0 and capacity <= 1000),
  created_at timestamptz not null default now()
);
alter table public.courses add column location_id uuid references public.training_locations(id);
alter table public.courses add column capacity_override integer check (capacity_override > 0 and capacity_override <= 1000);
create index courses_location_id_idx on public.courses(location_id);
create table public.season_locations (
  season_id uuid not null references public.seasons(id),
  location_id uuid not null references public.training_locations(id),
  primary key (season_id,location_id)
);
create index season_locations_location_idx on public.season_locations(location_id);
create table public.wix_plan_rules (
  id uuid primary key default gen_random_uuid(), site_id uuid not null, offer_id uuid not null,
  label text not null check (length(label) between 1 and 200),
  location_id uuid not null references public.training_locations(id),
  package_type text not null check (package_type in ('1x TRAIN','2x BEAT','3x REPEAT')),
  model text not null check (model in ('FLEX','MEMBER')),
  valid_from date not null, valid_until date check (valid_until > valid_from),
  day_source text not null check (day_source in ('form','fixed')),
  form_id uuid, field_key text, fixed_days text[], active boolean not null default false,
  verified_at timestamptz, verified_plan jsonb,
  created_at timestamptz not null default now(),
  unique(site_id,offer_id,valid_from),
  check (not active or verified_at is not null),
  check (day_source <> 'fixed' or (fixed_days is not null and cardinality(fixed_days) between 1 and 3
    and fixed_days <@ array['Montag','Mittwoch','Samstag']::text[])),
  check (not active or day_source <> 'form' or package_type = '3x REPEAT' or (form_id is not null and length(field_key) between 1 and 200))
);
create index wix_plan_rules_lookup_idx on public.wix_plan_rules(site_id,offer_id,valid_from);
create index wix_plan_rules_location_idx on public.wix_plan_rules(location_id);
-- Lock all writes for the same offer, including draft changes; no extension required.
create function public.check_wix_rule_window() returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.site_id::text || new.offer_id::text,0));
  if new.active and exists(select 1 from public.wix_plan_rules r where r.id <> new.id and r.site_id = new.site_id
    and r.offer_id = new.offer_id and r.active and daterange(r.valid_from,r.valid_until,'[)') && daterange(new.valid_from,new.valid_until,'[)'))
  then raise exception 'Aktive Preisplan-Zeiträume überschneiden sich.'; end if;
  return new;
end $$;
create trigger wix_rule_window before insert or update on public.wix_plan_rules for each row execute function public.check_wix_rule_window();
create table public.wix_memberships (
  id uuid primary key default gen_random_uuid(), site_id uuid not null, order_id uuid not null,
  customer_key text not null, contact_id uuid, member_id uuid,
  offer_id uuid not null, rule_id uuid not null references public.wix_plan_rules(id),
  location_id uuid not null references public.training_locations(id),
  full_name text not null, phone text,
  package_type text not null check (package_type in ('1x TRAIN','2x BEAT','3x REPEAT')),
  days text[] not null, next_days text[], started_on date not null,
  period_start date not null, period_end date, next_billing_at timestamptz,
  payment_status text not null,
  status text not null check (status in ('scheduled','active','renewal_reserved','pending_payment','failed','paused','cancel_at_end','ended','review')),
  canceled_at timestamptz, effective_end date, source_updated_at timestamptz not null,
  unique(site_id,order_id)
);
create index wix_memberships_rule_idx on public.wix_memberships(rule_id);
create index wix_memberships_location_idx on public.wix_memberships(location_id,status);
create table public.wix_period_entitlements (
  id uuid primary key default gen_random_uuid(), site_id uuid not null, order_id uuid not null,
  customer_key text not null, period_start date not null, period_end date,
  season_id uuid not null references public.seasons(id),
  season_booking_id uuid unique references public.season_bookings(id),
  membership_id uuid references public.wix_memberships(id),
  rule_id uuid not null references public.wix_plan_rules(id),
  model text not null check (model in ('FLEX','MEMBER')),
  status text not null check (status in ('confirmed','payment_pending','canceled','review')),
  payment_reference text, paid_amount numeric(12,2) check (paid_amount >= 0),
  source_updated_at timestamptz not null, unique(site_id,order_id,period_start,season_id),
  unique(membership_id,season_id)
);
create index wix_entitlements_season_idx on public.wix_period_entitlements(season_id);
create index wix_entitlements_rule_idx on public.wix_period_entitlements(rule_id);
create index wix_entitlements_membership_idx on public.wix_period_entitlements(membership_id);
create table public.member_season_reservations (
  id uuid primary key default gen_random_uuid(), membership_id uuid not null references public.wix_memberships(id),
  season_id uuid not null references public.seasons(id), location_id uuid not null references public.training_locations(id),
  days text[] not null, status text not null check (status in ('reserved','payment_pending','confirmed','canceled','review')),
  season_booking_id uuid references public.season_bookings(id), created_at timestamptz not null default now(),
  unique(membership_id,season_id)
);
create index member_reservations_season_idx on public.member_season_reservations(season_id,location_id);
create index member_reservations_location_idx on public.member_season_reservations(location_id);
create index member_reservations_booking_idx on public.member_season_reservations(season_booking_id);
create table public.wix_plan_reviews (
  id uuid primary key default gen_random_uuid(), site_id uuid not null, order_id uuid not null,
  source_updated_at timestamptz not null, offer_id uuid not null,
  status text not null, decision jsonb not null,
  updated_at timestamptz not null default now(), unique(site_id,order_id)
);
create table public.wix_plan_audit (
  id uuid primary key default gen_random_uuid(), site_id uuid not null, order_id uuid,
  actor_id uuid, action text not null, detail jsonb not null default '{}', created_at timestamptz not null default now()
);
create index wix_plan_audit_order_idx on public.wix_plan_audit(site_id,order_id,created_at);
create table public.wix_period_corrections (
  site_id uuid not null, order_id uuid not null, wix_period_start date not null,
  service_start date not null, service_end date not null check (service_end >= service_start),
  days text[], reason text not null check (length(reason) between 5 and 1000),
  actor_id uuid not null, updated_at timestamptz not null default now(),
  primary key(site_id,order_id,wix_period_start)
);
create table public.wix_payment_evidence (
  site_id uuid not null, order_id uuid not null, period_start date not null,
  status text not null check (status in ('paid','free','failed','refunded')),
  amount numeric(12,2) check (amount >= 0), reference text not null check (length(reference) between 3 and 500),
  actor_id uuid not null, created_at timestamptz not null default now(),
  primary key(site_id,order_id,period_start),
  check (status not in ('paid','free') or amount is not null), check (status <> 'free' or amount = 0)
);
-- No anonymous access and no grants based on mutable user metadata.
do $$ declare t text; begin
  foreach t in array array['training_locations','season_locations','wix_plan_rules','wix_memberships','wix_period_entitlements',
    'member_season_reservations','wix_plan_reviews','wix_plan_audit','wix_period_corrections','wix_payment_evidence'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to service_role',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy admin_read on public.%I for select to authenticated using ((select public.current_user_role()) = ''admin'')',t);
  end loop;
  foreach t in array array['training_locations','season_locations','wix_plan_rules'] loop
    execute format('grant insert,update on public.%I to authenticated',t);
    execute format('create policy admin_config on public.%I for all to authenticated using ((select public.current_user_role()) = ''admin'') with check ((select public.current_user_role()) = ''admin'')',t);
  end loop;
end $$;
revoke all on function public.check_wix_rule_window() from public,anon,authenticated;

create function public.refresh_member_reservations(location uuid) returns void language plpgsql set search_path = '' as $$
begin
  insert into public.member_season_reservations(membership_id,season_id,location_id,days,status)
  select m.id,s.id,m.location_id,coalesce(m.next_days,m.days),'reserved'
    from public.wix_memberships m join public.season_locations sl on sl.location_id=m.location_id
    join public.seasons s on s.id=sl.season_id
    where m.location_id=location and s.start_date>m.period_start and s.status not in ('closed','abgeschlossen')
      and m.status in ('scheduled','active','renewal_reserved','cancel_at_end')
      and (m.status<>'cancel_at_end' or m.effective_end is not null)
      and (m.effective_end is null or s.start_date<=m.effective_end)
      and not exists(select 1 from public.wix_period_entitlements e where e.membership_id=m.id and e.season_id=s.id and e.status='confirmed')
  on conflict(membership_id,season_id) do update set days=excluded.days
    where public.member_season_reservations.status in ('reserved','payment_pending');
  update public.member_season_reservations r set status='canceled'
    from public.wix_memberships m,public.seasons s where r.membership_id=m.id and r.season_id=s.id
      and r.location_id=location and r.status in ('reserved','payment_pending')
      and (m.status in ('ended','paused','failed','review') or (m.status='cancel_at_end' and m.effective_end is null) or (m.effective_end is not null and s.start_date>m.effective_end));
end $$;
create function public.reserve_new_season_members() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- The only caller is a trigger after an admin-authorized location assignment.
  perform public.refresh_member_reservations(new.location_id); return new;
end $$;
create trigger member_reserve_new_season after insert or update on public.season_locations
  for each row execute function public.reserve_new_season_members();
create function public.wix_apply_permanent_plan(incoming jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  site uuid := (incoming->>'site_id')::uuid; oid uuid := (incoming->>'order_id')::uuid;
  rule public.wix_plan_rules; membership uuid; booking uuid; old public.wix_period_entitlements;
  entitlement uuid; cid uuid; pstart date; pend date; sid uuid; result_status text := incoming->>'status';
  incoming_updated timestamptz := (incoming->>'source_updated_at')::timestamptz;
  days text[]; selected_courses uuid[];
begin
  if site is null or oid is null or incoming_updated is null then raise exception 'Importidentität fehlt.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(site::text||oid::text,0));
  insert into public.wix_plan_reviews(site_id,order_id,offer_id,source_updated_at,status,decision)
    values(site,oid,(incoming->>'offer_id')::uuid,incoming_updated,result_status,incoming)
    on conflict(site_id,order_id) do update set source_updated_at=excluded.source_updated_at,status=excluded.status,decision=excluded.decision,updated_at=now()
      where public.wix_plan_reviews.source_updated_at<=excluded.source_updated_at;
  if result_status='review' then return jsonb_build_object('status','review','message',incoming->>'message'); end if;
  -- Save the review row even if a downstream validation or write fails.
  begin
    select * into strict rule from public.wix_plan_rules where id=(incoming->>'rule_id')::uuid and site_id=site
      and offer_id=(incoming->>'offer_id')::uuid and active and verified_at is not null;
    pstart := (incoming#>>'{period,start}')::date; pend := (incoming#>>'{period,end}')::date; sid := (incoming->>'season_id')::uuid;
    if pstart is null or not (pstart >= rule.valid_from and (rule.valid_until is null or pstart < rule.valid_until)) then raise exception 'Leistungsbeginn außerhalb der Regel.'; end if;
    if not exists(select 1 from public.seasons s join public.season_locations sl on sl.season_id=s.id
      where s.id=sid and sl.location_id=rule.location_id and pstart between s.start_date and s.end_date and s.status not in ('closed','abgeschlossen'))
      then raise exception 'Season-Zuordnung nicht mehr gültig.'; end if;
    select array_agg(value) into days from jsonb_array_elements_text(incoming->'days');
    select array_agg(value::uuid) into selected_courses from jsonb_array_elements_text(incoming->'course_ids');
    if cardinality(days)<>(case rule.package_type when '1x TRAIN' then 1 when '2x BEAT' then 2 else 3 end)
      or cardinality(days)<>cardinality(selected_courses)
      or not days <@ array['Montag','Mittwoch','Samstag']::text[]
      or (select count(distinct d) from unnest(days) d)<>cardinality(days)
      or (select count(distinct c.weekday) from public.courses c where c.id=any(selected_courses) and c.location_id=rule.location_id and c.weekday=any(days))<>cardinality(days)
      then raise exception 'Trainingstage oder Kurszuordnung ungültig.'; end if;
    if rule.model='MEMBER' then
      select id into membership from public.wix_memberships where site_id=site and order_id=oid for update;
      if exists(select 1 from public.wix_memberships where id=membership and source_updated_at>incoming_updated) then
        return jsonb_build_object('status','ignored','message','Älterer Mitgliedschaftsstand wurde ignoriert.'); end if;
      insert into public.wix_memberships(site_id,order_id,customer_key,member_id,contact_id,offer_id,rule_id,location_id,full_name,phone,package_type,days,started_on,
        period_start,period_end,payment_status,status,effective_end,source_updated_at)
      values(site,oid,incoming->>'identity',(incoming->>'member_id')::uuid,(incoming->>'contact_id')::uuid,rule.offer_id,rule.id,rule.location_id,incoming#>>'{contact,full_name}',incoming#>>'{contact,phone}',rule.package_type,days,
        (incoming->>'started_on')::date,pstart,pend,incoming#>>'{payment,status}',incoming->>'membership_status',(incoming->>'effective_end')::date,incoming_updated)
      on conflict(site_id,order_id) do update set days=case when excluded.period_start>public.wix_memberships.period_start then excluded.days else public.wix_memberships.days end,
        next_days=case when excluded.period_start>public.wix_memberships.period_start then null else public.wix_memberships.next_days end,
        period_start=excluded.period_start,period_end=excluded.period_end,payment_status=excluded.payment_status,
        status=excluded.status,effective_end=excluded.effective_end,source_updated_at=excluded.source_updated_at
        where excluded.period_start>=public.wix_memberships.period_start
      returning id into membership;
      if membership is null then select id into membership from public.wix_memberships where site_id=site and order_id=oid;end if;
    end if;
    select * into old from public.wix_period_entitlements where site_id=site and order_id=oid and period_start=pstart and season_id=sid for update;
    if old.source_updated_at>incoming_updated then return jsonb_build_object('status','ignored','message','Älterer Leistungsstand ignoriert.'); end if;
    if old.season_booking_id is not null and exists(select 1 from public.season_bookings b where b.id=old.season_booking_id and (not b.selected_days@>days or not b.selected_days<@days)) then
      raise exception 'Bestätigte Teilnahme hat andere Trainingstage. Bitte den datierten Kurstagwechsel benutzen.';end if;
    if old.status='confirmed' and result_status='payment_pending' then
      perform public.refresh_member_reservations(rule.location_id);
      return jsonb_build_object('status','imported','message','Bereits bestätigte Teilnahme bleibt erhalten; Zahlungsstatus zur Prüfung.'); end if;
    if result_status='confirmed' then
      if incoming#>>'{payment,status}' not in ('paid','free') or incoming#>>'{payment,amount}' is null then raise exception 'Zahlungsnachweis fehlt.'; end if;
      if rule.model='MEMBER' and not exists(select 1 from public.wix_payment_evidence e where e.site_id=site and e.order_id=oid and e.period_start=pstart
        and e.status in ('paid','free') and e.amount=(incoming#>>'{payment,amount}')::numeric) then raise exception 'Periodengenaue Zahlungsbestätigung fehlt.'; end if;
      booking := old.season_booking_id;
      if booking is null then
        -- No automatic merge based on names or phone numbers. A possible manual
        -- legacy enrollment requires explicit reconciliation before any duplicate.
        perform pg_advisory_xact_lock(hashtextextended(site::text||(incoming->>'identity')||sid::text,0));
        select l.season_booking_id into booking from public.wix_booking_links l join public.season_bookings b on b.id=l.season_booking_id
          where l.site_id=site and l.order_id=oid and l.period_start=pstart and l.customer_key=incoming->>'identity'
          and b.season_id=sid and b.package_type=rule.package_type and b.selected_days@>days and b.selected_days<@days
          and not exists(select 1 from public.wix_period_entitlements e where e.season_booking_id=b.id and e.order_id<>oid);
        if exists(select 1 from public.wix_booking_links where site_id=site and order_id=oid and period_start=pstart) and booking is null then
          raise exception 'Explizit verknüpfte Buchung passt nicht zu Season, Paket oder Trainingstagen.';end if;
        if booking is null then
        if exists(select 1 from public.wix_period_entitlements e where e.site_id=site and e.customer_key=incoming->>'identity' and e.season_id=sid and e.season_booking_id is not null and e.order_id<>oid)
          or exists(select 1 from public.season_bookings b where b.season_id=sid and lower(trim(b.full_name))=lower(trim(incoming#>>'{contact,full_name}')))
          then raise exception 'Mögliche bestehende Season-Teilnahme: bitte manuell abgleichen; keine Namenszusammenführung.'; end if;
        insert into public.season_bookings(season_id,full_name,phone,package_type,contact_status,selected_days,start_date,counts_for_level_up,paid_amount)
          values(sid,incoming#>>'{contact,full_name}',incoming#>>'{contact,phone}',rule.package_type,'zugesagt',days,pstart,true,(incoming#>>'{payment,amount}')::numeric)
          returning id into booking;
        foreach cid in array selected_courses loop
          insert into public.participants(course_id,season_id,season_booking_id,full_name,phone)
            values(cid,sid,booking,incoming#>>'{contact,full_name}',incoming#>>'{contact,phone}');
        end loop;
        end if;
      end if;
    else booking := old.season_booking_id;
    end if;
    insert into public.wix_period_entitlements(site_id,order_id,customer_key,period_start,period_end,season_id,season_booking_id,membership_id,rule_id,model,status,payment_reference,paid_amount,source_updated_at)
      values(site,oid,incoming->>'identity',pstart,pend,sid,booking,membership,rule.id,rule.model,result_status,incoming#>>'{payment,reference}',(incoming#>>'{payment,amount}')::numeric,incoming_updated)
      on conflict(site_id,order_id,period_start,season_id) do update set status=excluded.status,season_booking_id=excluded.season_booking_id,
        paid_amount=excluded.paid_amount,payment_reference=excluded.payment_reference,source_updated_at=excluded.source_updated_at returning id into entitlement;
    if result_status='confirmed' and booking is not null then
      update public.booking_access_blocks set active=false where season_booking_id=booking and source like 'cashier:%';
    end if;
    if membership is not null then
      insert into public.member_season_reservations(membership_id,season_id,location_id,days,status,season_booking_id)
        values(membership,sid,rule.location_id,days,result_status,booking)
        on conflict(membership_id,season_id) do update set status=excluded.status,season_booking_id=excluded.season_booking_id;
      perform public.refresh_member_reservations(rule.location_id);
    end if;
    insert into public.wix_plan_audit(site_id,order_id,action,detail) values(site,oid,'processed',jsonb_build_object('entitlement_id',entitlement,'status',result_status));
    return jsonb_build_object('status',case when result_status='confirmed' then 'imported' else result_status end,'message',incoming->>'message','target_id',booking);
  exception when others then
    update public.wix_plan_reviews set status='review',decision=incoming||jsonb_build_object('status','review','message',sqlerrm),updated_at=now() where site_id=site and order_id=oid;
    return jsonb_build_object('status','review','message',sqlerrm);
  end;
end $$;
revoke all on function public.refresh_member_reservations(uuid),public.reserve_new_season_members(),public.wix_apply_permanent_plan(jsonb) from public,anon,authenticated;
grant execute on function public.refresh_member_reservations(uuid),public.wix_apply_permanent_plan(jsonb) to service_role;
create function public.wix_record_plan_correction(action_name text,payload jsonb,actor uuid) returns jsonb language plpgsql set search_path = '' as $$
declare site uuid := (payload->>'site_id')::uuid; oid uuid := (payload->>'order_id')::uuid;
begin
  if not exists(select 1 from public.profiles where user_id=actor and role='admin') then raise exception 'Nur Admins dürfen Importkorrekturen bestätigen.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(site::text||oid::text,0));
  if action_name='correction' then
    insert into public.wix_period_corrections(site_id,order_id,wix_period_start,service_start,service_end,days,reason,actor_id)
      values(site,oid,(payload->>'wix_period_start')::date,(payload->>'service_start')::date,(payload->>'service_end')::date,
        case when jsonb_typeof(payload->'days')='array' then array(select jsonb_array_elements_text(payload->'days')) else null end,payload->>'reason',actor)
      on conflict(site_id,order_id,wix_period_start) do update set service_start=excluded.service_start,service_end=excluded.service_end,days=excluded.days,reason=excluded.reason,actor_id=excluded.actor_id,updated_at=now();
  elsif action_name='payment' then
    insert into public.wix_payment_evidence(site_id,order_id,period_start,status,amount,reference,actor_id)
      values(site,oid,(payload->>'period_start')::date,payload->>'status',(payload->>'amount')::numeric,payload->>'reference',actor)
      on conflict(site_id,order_id,period_start) do update set status=excluded.status,amount=excluded.amount,reference=excluded.reference,actor_id=excluded.actor_id,created_at=now();
  else raise exception 'Unbekannte Korrekturaktion.'; end if;
  insert into public.wix_plan_audit(site_id,order_id,actor_id,action,detail) values(site,oid,actor,action_name,payload);
  return jsonb_build_object('status','saved','message','Korrektur mit Prüfvermerk gespeichert. Bitte Vorschau erneut laden.');
end $$;
revoke all on function public.wix_record_plan_correction(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.wix_record_plan_correction(text,jsonb,uuid) to service_role;
create function public.wix_change_next_days(target_membership uuid,new_days text[],actor uuid) returns jsonb language plpgsql set search_path = '' as $$
declare m public.wix_memberships;
begin
  if not exists(select 1 from public.profiles where user_id=actor and role='admin') then raise exception 'Nur berechtigte Admins dürfen diese Änderung bestätigen.'; end if;
  select * into strict m from public.wix_memberships where id=target_membership;
  perform pg_advisory_xact_lock(hashtextextended(m.site_id::text||m.order_id::text,0));
  if cardinality(new_days)<>(case m.package_type when '1x TRAIN' then 1 when '2x BEAT' then 2 else 3 end)
    or (select count(distinct d) from unnest(new_days) d)<>cardinality(new_days)
    or not new_days <@ array['Montag','Mittwoch','Samstag']::text[] then raise exception 'Ungültige Trainingstage.'; end if;
  update public.wix_memberships set next_days=new_days where id=target_membership;
  perform public.refresh_member_reservations(m.location_id);
  insert into public.wix_plan_audit(site_id,order_id,actor_id,action,detail)
    values(m.site_id,m.order_id,actor,'next_days',jsonb_build_object('before',coalesce(m.next_days,m.days),'after',new_days));
  return jsonb_build_object('status','saved','message','Trainingstage ab der nächsten Season gespeichert; bestehende Anwesenheiten bleiben erhalten.');
end $$;
revoke all on function public.wix_change_next_days(uuid,text[],uuid) from public,anon,authenticated;
grant execute on function public.wix_change_next_days(uuid,text[],uuid) to service_role;
commit;
