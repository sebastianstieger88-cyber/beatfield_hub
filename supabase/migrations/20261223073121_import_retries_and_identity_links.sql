begin;
create table public.wix_booking_links (
 site_id uuid not null,order_id uuid not null,period_start date not null,season_booking_id uuid not null references public.season_bookings(id),
 customer_key text not null,actor_id uuid not null,reason text not null check(length(reason) between 5 and 1000),created_at timestamptz not null default now(),
 primary key(site_id,order_id,period_start),unique(season_booking_id)
);
alter table public.wix_booking_links enable row level security;
revoke all on public.wix_booking_links from anon,authenticated;
grant select on public.wix_booking_links to authenticated;
create policy wix_booking_links_admin on public.wix_booking_links for select to authenticated using((select public.current_user_role())='admin');
grant select,insert,update on public.wix_booking_links to service_role;
create function public.wix_link_existing_booking(link jsonb,actor uuid) returns jsonb language plpgsql set search_path='' as $$
declare site uuid:=(link->>'site_id')::uuid;oid uuid:=(link->>'order_id')::uuid;booking uuid:=(link->>'season_booking_id')::uuid;
begin
 if not exists(select 1 from public.profiles where user_id=actor and role='admin') then raise exception 'Nur Admins dürfen bestehende Teilnahmen verknüpfen.';end if;
 perform pg_advisory_xact_lock(hashtextextended(site::text||oid::text,0));
 if exists(select 1 from public.wix_period_entitlements where season_booking_id=booking and (site_id<>site or order_id<>oid)) then raise exception 'Buchung ist bereits mit einer anderen Wix-Bestellung verknüpft.';end if;
 insert into public.wix_booking_links(site_id,order_id,period_start,season_booking_id,customer_key,actor_id,reason)
   values(site,oid,(link->>'period_start')::date,booking,link->>'customer_key',actor,link->>'reason')
   on conflict(site_id,order_id,period_start) do update set season_booking_id=excluded.season_booking_id,customer_key=excluded.customer_key,actor_id=excluded.actor_id,reason=excluded.reason,created_at=now();
 insert into public.wix_plan_audit(site_id,order_id,actor_id,action,detail) values(site,oid,actor,'explicit_booking_link',link);
 return jsonb_build_object('status','saved','message','Ausgewählte Teilnahme eindeutig verknüpft. Vorschau erneut prüfen.');
end $$;

create table public.wix_import_jobs (
 site_id uuid not null,kind text not null check(kind in ('plan','booking')),external_id uuid not null,
 version bigint not null default 1,processing_status text not null default 'pending' check(processing_status in ('pending','processing','processed','review')),
 next_attempt_at timestamptz not null default now(),attempts integer not null default 0,lease_token uuid,lease_until timestamptz,last_result text,
 primary key(site_id,kind,external_id)
);
create index wix_import_jobs_pending_idx on public.wix_import_jobs(next_attempt_at) where processing_status in ('pending','processing');
alter table public.wix_import_jobs enable row level security;
revoke all on public.wix_import_jobs from anon,authenticated;
grant select on public.wix_import_jobs to authenticated;
create policy wix_import_jobs_admin on public.wix_import_jobs for select to authenticated using((select public.current_user_role())='admin');
grant select,insert,update on public.wix_import_jobs to service_role;
create function public.wix_queue_import(site uuid,import_kind text,external uuid) returns void language sql set search_path='' as $$
 insert into public.wix_import_jobs(site_id,kind,external_id) values(site,import_kind,external)
 on conflict(site_id,kind,external_id) do update set version=public.wix_import_jobs.version+1,processing_status='pending',next_attempt_at=now()
$$;
create function public.wix_claim_import_jobs(batch_size integer default 3,source_site uuid default null) returns setof public.wix_import_jobs language sql set search_path='' as $$
 with jobs as(select site_id,kind,external_id from public.wix_import_jobs where (source_site is null or site_id=source_site) and ((processing_status='pending' and next_attempt_at<=now()) or (processing_status='processing' and lease_until<now()))
   order by next_attempt_at for update skip locked limit greatest(1,least(batch_size,3)))
 update public.wix_import_jobs j set processing_status='processing',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes'
   from jobs where j.site_id=jobs.site_id and j.kind=jobs.kind and j.external_id=jobs.external_id returning j.*
$$;
create function public.wix_finish_import_job(job jsonb,result_status text,result_message text) returns void language plpgsql set search_path='' as $$
begin
 if result_status not in ('processed','pending','review') then raise exception 'Ungültiger Importstatus.';end if;
 update public.wix_import_jobs j set processing_status=result_status,last_result=left(result_message,1000),lease_until=null,
   next_attempt_at=now()+make_interval(secs=>least(3600,60*power(2,least(attempts,6)))::integer)
   where j.site_id=(job->>'site_id')::uuid and j.kind=job->>'kind' and j.external_id=(job->>'external_id')::uuid
     and j.version=(job->>'version')::bigint and j.lease_token=(job->>'lease_token')::uuid and j.processing_status='processing';
end $$;
create function public.wix_payment_evidence_source() returns trigger language plpgsql set search_path='' as $$
begin if new.actor_id is not null then new.source:='manual';new.event_id:=null;end if;return new;end $$;
create trigger payment_evidence_source before insert or update on public.wix_payment_evidence for each row execute function public.wix_payment_evidence_source();
alter table public.wix_payment_evidence drop constraint wix_payment_evidence_status_check;
alter table public.wix_payment_evidence add constraint wix_payment_evidence_status_check check(status in ('paid','free','failed','refunded','review'));
alter table public.wix_payment_evidence drop constraint wix_payment_evidence_source_check;
alter table public.wix_payment_evidence add constraint wix_payment_evidence_source_check check(source in ('manual','wix_cashier','wix_order_free'));
create function public.wix_confirm_free_member_period(proof jsonb) returns void language plpgsql set search_path='' as $$
declare site uuid:=(proof->>'site_id')::uuid;oid uuid:=(proof->>'order_id')::uuid;begin
 if proof->>'status'<>'free' or (proof->>'amount')::numeric<>0 or proof#>>'{span,price,total}' is null or (proof#>>'{span,price,total}')::numeric<>0
   or proof#>>'{span,price,currency}'<>'EUR' or proof->>'reference'<>'free-order:'||oid::text||':cycle:'||(proof->>'cycle_number') then raise exception 'Kein eindeutiger kostenloser Leistungszeitraum.';end if;
 perform pg_advisory_xact_lock(hashtextextended(site::text||oid::text,0));
 if exists(select 1 from public.wix_payment_evidence where site_id=site and order_id=oid and period_start=(proof->>'period_start')::date and status not in ('free')) then raise exception 'Vorhandener Zahlungsstand widerspricht kostenlosem Zeitraum.';end if;
 insert into public.wix_payment_evidence(site_id,order_id,period_start,status,amount,reference,source)
  values(site,oid,(proof->>'period_start')::date,'free',0,proof->>'reference','wix_order_free') on conflict(site_id,order_id,period_start) do nothing;
 insert into public.wix_plan_audit(site_id,order_id,action,detail) values(site,oid,'verified_free_cycle',proof);
end $$;
revoke all on function public.wix_confirm_free_member_period(jsonb) from public,anon,authenticated;
grant execute on function public.wix_confirm_free_member_period(jsonb) to service_role;
create function public.wix_invalidate_changed_payment() returns trigger language plpgsql set search_path='' as $$
declare booking uuid;begin
 if new.currency<>'EUR' or new.cycle_number is null or not (new.status in ('refunded','failed') or new.refunded_amount>0) then return new;end if;
 -- An older delivery cannot invalidate a newer payment snapshot.
 if exists(select 1 from public.wix_member_payment_events e where e.site_id=new.site_id and e.transaction_id=new.transaction_id and e.event_time>new.event_time) then return new;end if;
 update public.wix_payment_evidence ev set status=case when new.refunded_amount>0 and new.refunded_amount<new.amount then 'review' else new.status end
   where ev.site_id=new.site_id and ev.order_id=new.order_id and ev.reference=new.transaction_id;
 if new.refunded_amount>0 then
  update public.season_bookings b set paid_amount=greatest(0,e.paid_amount-new.refunded_amount)
   from public.wix_period_entitlements e where e.site_id=new.site_id and e.order_id=new.order_id and e.payment_reference=new.transaction_id and e.season_booking_id=b.id;
 end if;
 if new.status in ('refunded','failed') then
  for booking in select e.season_booking_id from public.wix_period_entitlements e where e.site_id=new.site_id and e.order_id=new.order_id and e.payment_reference=new.transaction_id and e.season_booking_id is not null loop
   insert into public.booking_access_blocks(season_booking_id,valid_from,reason,source)
    values(booking,(now() at time zone 'Europe/Berlin')::date,new.status,'cashier:'||new.transaction_id)
    on conflict(season_booking_id,valid_from,source) do update set active=true,reason=excluded.reason;
  end loop;
 end if;
 update public.wix_memberships m set status='review',payment_status=new.status where m.site_id=new.site_id and m.order_id=new.order_id
  and exists(select 1 from public.wix_payment_evidence ev where ev.site_id=m.site_id and ev.order_id=m.order_id and ev.period_start=m.period_start and ev.reference=new.transaction_id);
 insert into public.wix_plan_audit(site_id,order_id,action,detail) values(new.site_id,new.order_id,'payment_changed',jsonb_build_object('event_id',new.event_id,'status',new.status,'refunded_amount',new.refunded_amount));
 return new;
end $$;
create trigger member_payment_changed after insert on public.wix_member_payment_events for each row execute function public.wix_invalidate_changed_payment();
revoke all on function public.wix_invalidate_changed_payment() from public,anon,authenticated;
revoke all on function public.wix_link_existing_booking(jsonb,uuid),public.wix_queue_import(uuid,text,uuid),public.wix_claim_import_jobs(integer,uuid),public.wix_finish_import_job(jsonb,text,text),public.wix_payment_evidence_source() from public,anon,authenticated;
grant execute on function public.wix_link_existing_booking(jsonb,uuid),public.wix_queue_import(uuid,text,uuid),public.wix_claim_import_jobs(integer,uuid),public.wix_finish_import_job(jsonb,text,text) to service_role;
commit;
