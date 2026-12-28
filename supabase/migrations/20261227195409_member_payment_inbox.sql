begin;
-- Minimal verified notices, persisted BEFORE Wix resolution. No raw JWT/contact data.
create table public.wix_member_payment_inbox (
 site_id uuid not null,event_id uuid not null,notice jsonb not null,
 received_at timestamptz not null default now(),status text not null default 'pending'
 check(status in ('pending','processing','processed','review')),
 attempts integer not null default 0,next_attempt_at timestamptz not null default now(),
 lease_token uuid,lease_until timestamptz,last_result text,
 primary key(site_id,event_id),check(jsonb_typeof(notice)='object')
);
alter table public.wix_member_payment_inbox enable row level security;
revoke all on public.wix_member_payment_inbox from public,anon,authenticated;
grant select,insert,update on public.wix_member_payment_inbox to service_role;
create index wix_member_inbox_due on public.wix_member_payment_inbox(next_attempt_at) where status in ('pending','processing');
create function public.wix_receive_payment_notice(source_site uuid,incoming jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare prior jsonb; eid uuid:=(incoming->>'event_id')::uuid;
begin
 if source_site is null or eid is null or incoming->>'ecommerce_order_id' is null then raise exception 'Notice identity missing'; end if;
 insert into public.wix_member_payment_inbox(site_id,event_id,notice) values(source_site,eid,incoming) on conflict do nothing;
 select notice into strict prior from public.wix_member_payment_inbox where site_id=source_site and event_id=eid;
 if prior<>incoming then raise exception 'Conflicting payment notice'; end if;
 return jsonb_build_object('status','queued');
end $$;
create function public.wix_claim_payment_notices(source_site uuid,batch_size integer default 3)
returns setof public.wix_member_payment_inbox language sql set search_path='' as $$
 with due as (select site_id,event_id from public.wix_member_payment_inbox
 where site_id=source_site and ((status='pending' and next_attempt_at<=now()) or (status='processing' and lease_until<now()))
 order by next_attempt_at,received_at,event_id for update skip locked limit greatest(1,least(batch_size,5)))
 update public.wix_member_payment_inbox i set status='processing',attempts=attempts+1,
 lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes'
 from due d where i.site_id=d.site_id and i.event_id=d.event_id returning i.*
$$;
create function public.wix_finish_payment_notice(source_site uuid,receipt_id uuid,lease uuid,result_status text,result_message text)
returns void language plpgsql set search_path='' as $$
begin
 if result_status not in ('pending','processed','review') then raise exception 'Invalid notice result';end if;
 update public.wix_member_payment_inbox set status=result_status,last_result=left(result_message,300),lease_until=null,
 next_attempt_at=now()+make_interval(secs=>least(3600,60*power(2,least(attempts,6)))::integer)
 where site_id=source_site and event_id=receipt_id and lease_token=lease and status='processing';
end $$;
revoke all on function public.wix_receive_payment_notice(uuid,jsonb),public.wix_claim_payment_notices(uuid,integer),public.wix_finish_payment_notice(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.wix_receive_payment_notice(uuid,jsonb),public.wix_claim_payment_notices(uuid,integer),public.wix_finish_payment_notice(uuid,uuid,uuid,text,text) to service_role;
commit;
