begin;
-- Recheck saved, verified eCommerce payment identities without requiring a new
-- webhook. Pending deliveries take priority; completed ones rotate hourly.
create or replace function public.wix_claim_payment_notices(source_site uuid,batch_size integer default 3)
returns setof public.wix_member_payment_inbox language sql set search_path='' as $$
 with due as (select site_id,event_id from public.wix_member_payment_inbox
 where site_id=source_site and ((status='pending' and next_attempt_at<=now())
 or (status='processing' and lease_until<now())
 or (status in ('processed','review') and notice->>'status'='paid' and next_attempt_at<=now()))
 order by (status in ('processed','review')),next_attempt_at,received_at,event_id
 for update skip locked limit greatest(1,least(batch_size,5)))
 update public.wix_member_payment_inbox i set status='processing',attempts=attempts+1,
 lease_token=gen_random_uuid(),lease_until=now()+interval '3 minutes'
 from due d where i.site_id=d.site_id and i.event_id=d.event_id returning i.*
$$;
create or replace function public.wix_finish_payment_notice(source_site uuid,receipt_id uuid,lease uuid,result_status text,result_message text)
returns void language plpgsql set search_path='' as $$
begin
 if result_status not in ('pending','processed','review') then raise exception 'Invalid notice result';end if;
 update public.wix_member_payment_inbox set status=result_status,last_result=left(result_message,300),lease_until=null,
 next_attempt_at=now()+case when result_status in ('processed','review') then interval '1 hour'
 else make_interval(secs=>least(3600,60*power(2,least(attempts,6)))::integer) end
 where site_id=source_site and event_id=receipt_id and lease_token=lease and status='processing';
end $$;
create index if not exists wix_member_inbox_recheck_due on public.wix_member_payment_inbox(next_attempt_at)
 where status in ('processed','review') and notice->>'status'='paid';

-- Extend the existing append-only journal trigger. Original paid events and
-- entitlement amounts remain as history; net booking revenue becomes zero.
create or replace function public.wix_invalidate_changed_payment() returns trigger language plpgsql set search_path='' as $$
declare booking uuid;begin
 if new.currency<>'EUR' or new.cycle_number is null or not (new.status in ('refunded','failed') or new.refunded_amount>0) then return new;end if;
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
 if new.status='refunded' and new.refunded_amount=new.amount and new.amount>0 then
  update public.wix_period_entitlements set status='canceled'
  where site_id=new.site_id and order_id=new.order_id and payment_reference=new.transaction_id;
  update public.member_season_reservations r set status='canceled'
  where exists(select 1 from public.wix_period_entitlements e where e.site_id=new.site_id
   and e.order_id=new.order_id and e.payment_reference=new.transaction_id and e.season_booking_id=r.season_booking_id);
  update public.wix_member_payment_events set processing_status='processed',lease_until=null,
   last_result='Vollerstattung abgeglichen; ursprüngliche Buchung und Historien erhalten.'
  where site_id=new.site_id and event_id=new.event_id;
 end if;
 update public.wix_memberships m set status=case when m.status in ('cancel_at_end','ended') then m.status else 'review' end,payment_status=new.status
 where m.site_id=new.site_id and m.order_id=new.order_id
 and exists(select 1 from public.wix_payment_evidence ev where ev.site_id=m.site_id and ev.order_id=m.order_id and ev.period_start=m.period_start and ev.reference=new.transaction_id);
 insert into public.wix_plan_audit(site_id,order_id,action,detail) values(new.site_id,new.order_id,'payment_changed',jsonb_build_object('event_id',new.event_id,'status',new.status,'refunded_amount',new.refunded_amount));
 return new;
end $$;
revoke all on function public.wix_claim_payment_notices(uuid,integer),public.wix_finish_payment_notice(uuid,uuid,uuid,text,text),public.wix_invalidate_changed_payment() from public,anon,authenticated;
grant execute on function public.wix_claim_payment_notices(uuid,integer),public.wix_finish_payment_notice(uuid,uuid,uuid,text,text) to service_role;
commit;
