begin;
create table public.wix_member_payment_events (
  site_id uuid not null,event_id uuid not null,event_time timestamptz not null,order_id uuid not null,
  transaction_id text not null check(length(transaction_id) between 1 and 200),cycle_number integer,
  status text not null check(status in ('paid','pending','failed','refunded','review')),
  amount numeric(12,2) not null check(amount>=0),refunded_amount numeric(12,2) not null default 0 check(refunded_amount>=0),
  currency text not null,contact_id uuid,message text not null,
  received_at timestamptz not null default now(),processing_status text not null default 'pending'
    check(processing_status in ('pending','processing','processed','review')),
  attempts integer not null default 0,next_attempt_at timestamptz not null default now(),
  lease_token uuid,lease_until timestamptz,last_result text,
  primary key(site_id,event_id)
);
create index wix_member_payments_order_idx on public.wix_member_payment_events(site_id,order_id,cycle_number,event_time);
create index wix_member_payments_pending_idx on public.wix_member_payment_events(next_attempt_at) where processing_status in ('pending','processing');
alter table public.wix_member_payment_events enable row level security;
revoke all on public.wix_member_payment_events from anon,authenticated;
grant select on public.wix_member_payment_events to authenticated;
create policy payment_events_admin_read on public.wix_member_payment_events for select to authenticated using((select public.current_user_role())='admin');
grant select,insert,update on public.wix_member_payment_events to service_role;
alter table public.wix_payment_evidence alter column actor_id drop not null;
alter table public.wix_payment_evidence add column source text not null default 'manual' check(source in ('manual','wix_cashier'));
alter table public.wix_payment_evidence add column event_id uuid;
alter table public.wix_payment_evidence add constraint wix_payment_evidence_event_fkey foreign key(site_id,event_id) references public.wix_member_payment_events(site_id,event_id);
create index wix_payment_evidence_event_idx on public.wix_payment_evidence(site_id,event_id);

create function public.wix_receive_member_payment(payment jsonb) returns jsonb language plpgsql set search_path='' as $$
declare site uuid:=(payment->>'site_id')::uuid;oid uuid:=(payment->>'order_id')::uuid;event uuid:=(payment->>'event_id')::uuid;previous public.wix_member_payment_events;
begin
  perform pg_advisory_xact_lock(hashtextextended(site::text||oid::text,0));
  select * into previous from public.wix_member_payment_events where site_id=site and event_id=event;
  if found then
    if previous.order_id<>oid or previous.transaction_id<>payment->>'transaction_id'
      or previous.status<>payment->>'status' or previous.amount<>(payment->>'amount')::numeric
      or previous.event_time<>(payment->>'event_time')::timestamptz then raise exception 'Ereignis-ID wurde mit widersprüchlichen Daten erneut zugestellt.';end if;
    return jsonb_build_object('status','received','duplicate',true);
  end if;
  if exists(select 1 from public.wix_member_payment_events where site_id=site and transaction_id=payment->>'transaction_id'
    and (order_id<>oid or cycle_number is distinct from (payment->>'cycle_number')::integer)) then raise exception 'Transaktion ist bereits einem anderen Auftrag oder Zyklus zugeordnet.';end if;
  insert into public.wix_member_payment_events(site_id,event_id,event_time,order_id,transaction_id,cycle_number,status,amount,refunded_amount,currency,contact_id,message,processing_status)
    values(site,event,(payment->>'event_time')::timestamptz,oid,payment->>'transaction_id',(payment->>'cycle_number')::integer,payment->>'status',
      (payment->>'amount')::numeric,(payment->>'refunded_amount')::numeric,payment->>'currency',(payment->>'contact_id')::uuid,payment->>'message',
      case when payment->>'status'='review' then 'review' else 'pending' end);
  return jsonb_build_object('status','received','duplicate',false);
end $$;

create function public.wix_confirm_member_payment(proof jsonb) returns void language plpgsql set search_path='' as $$
declare p public.wix_member_payment_events;site uuid:=(proof->>'site_id')::uuid;oid uuid:=(proof->>'order_id')::uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(site::text||oid::text,0));
  select * into strict p from public.wix_member_payment_events where site_id=site and event_id=(proof->>'event_id')::uuid and order_id=oid;
  if p.status<>'paid' or p.currency<>'EUR' or p.cycle_number<>(proof->>'cycle_number')::integer
    or p.transaction_id<>proof->>'reference' or p.amount<>(proof->>'amount')::numeric then raise exception 'Zahlungsbeweis stimmt nicht mit dem verifizierten Ereignis überein.';end if;
  if exists(select 1 from public.wix_member_payment_events e where e.site_id=site and e.order_id=oid and e.cycle_number=p.cycle_number
    and ((e.transaction_id=p.transaction_id and e.event_time>p.event_time)
      or (e.event_time>=p.event_time and e.status in ('refunded','review'))
      or (e.transaction_id<>p.transaction_id and e.status='paid' and not exists(select 1 from public.wix_member_payment_events newer where newer.site_id=site and newer.transaction_id=e.transaction_id and newer.event_time>e.event_time))))
    then raise exception 'Neuerer oder widersprüchlicher Zahlungsstand; erneut prüfen.';end if;
  if exists(select 1 from public.wix_payment_evidence where site_id=site and order_id=oid and reference=p.transaction_id
    and period_start<>(proof->>'period_start')::date) then raise exception 'Zahlung wurde bereits einer anderen Leistungsperiode zugeordnet.';end if;
  insert into public.wix_payment_evidence(site_id,order_id,period_start,status,amount,reference,actor_id,source,event_id)
    values(site,oid,(proof->>'period_start')::date,proof->>'status',p.amount,p.transaction_id,null,'wix_cashier',p.event_id)
    on conflict(site_id,order_id,period_start) do update set status=excluded.status,amount=excluded.amount,reference=excluded.reference,
      actor_id=null,source='wix_cashier',event_id=excluded.event_id,created_at=now();
  insert into public.wix_plan_audit(site_id,order_id,action,detail) values(site,oid,'automatic_payment',jsonb_build_object('event_id',p.event_id,'cycle',p.cycle_number,'period_start',proof->>'period_start','amount',p.amount));
end $$;

create function public.wix_claim_member_payments(batch_size integer default 5,source_site uuid default null) returns setof public.wix_member_payment_events language sql set search_path='' as $$
  with jobs as (
    select site_id,event_id from public.wix_member_payment_events
      where (source_site is null or site_id=source_site) and cycle_number>=1 and ((processing_status='pending' and next_attempt_at<=now()) or (processing_status='processing' and lease_until<now()))
      order by next_attempt_at,event_time for update skip locked limit greatest(1,least(batch_size,5))
  )
  update public.wix_member_payment_events p set processing_status='processing',attempts=attempts+1,
    lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes'
    from jobs j where p.site_id=j.site_id and p.event_id=j.event_id returning p.*
$$;
create function public.wix_finish_member_payment(receipt_id uuid,lease_token uuid,result_status text,result_message text) returns void language plpgsql set search_path='' as $$
begin
  if result_status not in ('processed','pending','review') then raise exception 'Ungültiger Verarbeitungsstatus.';end if;
  update public.wix_member_payment_events p set processing_status=result_status,last_result=left(result_message,1000),
    next_attempt_at=now()+make_interval(secs=>least(3600,60*power(2,least(attempts,6)))::integer),lease_until=null
    where p.event_id=receipt_id and p.lease_token=wix_finish_member_payment.lease_token and processing_status='processing';
end $$;
revoke all on function public.wix_receive_member_payment(jsonb),public.wix_confirm_member_payment(jsonb),public.wix_claim_member_payments(integer,uuid),public.wix_finish_member_payment(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.wix_receive_member_payment(jsonb),public.wix_confirm_member_payment(jsonb),public.wix_claim_member_payments(integer,uuid),public.wix_finish_member_payment(uuid,uuid,text,text) to service_role;
commit;
