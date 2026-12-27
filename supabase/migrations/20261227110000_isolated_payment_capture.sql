-- Separate non-exposed journal: no foreign keys, queue, triggers or booking access.
create schema wix_payment_capture;
revoke all on schema wix_payment_capture from public, anon, authenticated, service_role;
create table wix_payment_capture.events (
  event_id uuid primary key,
  received_at timestamptz not null default now(),
  data jsonb not null
);
alter table wix_payment_capture.events enable row level security;
revoke all on wix_payment_capture.events from public, anon, authenticated, service_role;
create function public.wix_capture_payment_only(incoming jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare stored jsonb;
begin
  if now() >= '2026-12-30T12:00:00Z'::timestamptz then raise exception 'Capture expired'; end if;
  if jsonb_typeof(incoming) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(incoming)) <> 11
    or not (incoming ?& array['site_id','instance_id','event_id','event_time','event_type','ecommerce_order_id','cashier_order_id','transaction_id','status','amount','currency'])
    or exists(select 1 from jsonb_each(incoming) e where e.value = 'null'::jsonb or (e.key <> 'amount' and jsonb_typeof(e.value) <> 'string'))
    or incoming->>'currency' is distinct from 'EUR'
    or incoming->>'event_type' not in ('TRANSACTION_CREATED','TRANSACTION_UPDATED','TRANSACTION_STATUS_CHANGED')
    or incoming->>'status' not in ('APPROVED','PENDING','DECLINED','CANCELED','VOIDED','REFUNDED','PARTIALLY_REFUNDED','AUTHORIZED','INITIALIZED','IN_PROCESS')
    or jsonb_typeof(incoming->'amount') is distinct from 'number'
    or (incoming->>'amount')::numeric < 0 or (incoming->>'amount')::numeric > 100000000
    or (incoming->>'amount')::numeric <> round((incoming->>'amount')::numeric,2)
    or (incoming->>'event_time')::timestamptz > now()+interval '30 seconds'
    then raise exception 'Invalid isolated event'; end if;
  perform (incoming->>'site_id')::uuid,(incoming->>'instance_id')::uuid,(incoming->>'ecommerce_order_id')::uuid,
    (incoming->>'cashier_order_id')::uuid,(incoming->>'transaction_id')::uuid;
  -- Serialize the small bounded diagnostic journal, including concurrent retries.
  perform pg_advisory_xact_lock(27122026);
  select data into stored from wix_payment_capture.events where event_id=(incoming->>'event_id')::uuid;
  if found then
    if stored <> incoming then raise exception 'Conflicting event ID'; end if;
    return jsonb_build_object('status','duplicate');
  end if;
  if (select count(*) from wix_payment_capture.events) >= 500 then raise exception 'Capture limit reached'; end if;
  insert into wix_payment_capture.events(event_id,data) values ((incoming->>'event_id')::uuid,incoming);
  return jsonb_build_object('status','captured-isolated');
end $$;
revoke all on function public.wix_capture_payment_only(jsonb) from public, anon, authenticated;
grant execute on function public.wix_capture_payment_only(jsonb) to service_role;
