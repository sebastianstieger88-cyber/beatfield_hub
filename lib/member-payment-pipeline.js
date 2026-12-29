import {memberPlanAllowed} from './release-policy.js';
import {resolveWixPlanOrder} from './wix-server.js';
import {dbRequest,WixError} from './wix-server.js';
import {verifyPaymentWebhook} from './wix-member-payments.js';
import {resolveEcommerceMemberPayment} from './ecommerce-member-payments.js';
import {memberReadFetcher} from './member-read-access.js';
import {reconcilePendingMemberPayments} from './member-payment-worker.js';
import {processPermanentOrder} from './permanent-wix-server.js';
import {PlanReview} from './permanent-plans.js';
import {persistVerifiedPayment} from './verified-payment-store.js';

export const memberProcessingEnabled=env=>env.WIX_MEMBER_PAYMENTS_ENABLED==='true'&&env.WIX_PERMANENT_PLANS_ENABLED==='true';

// Persist first. Wix resolution and enrollment never determine webhook acknowledgement.
export async function receiveMemberPayment(raw,env,{fetcher=fetch}={}){
 if(!memberProcessingEnabled(env))return {disabled:true};
 const notice=await verifyPaymentWebhook(raw,env);
 if(notice.ignored)return {status:'ignored'};
 if(notice.requiresEcommerceResolution){
  return dbRequest(env,'rpc/wix_receive_payment_notice',{source_site:env.WIX_SITE_ID,incoming:notice},fetcher);
 }
 if(env.WIX_SITE_ID==='80cb1b80-5d9e-4b21-9244-92874f17eec8'){
  const order=await resolveWixPlanOrder(env,notice.order_id,memberReadFetcher(env,fetcher));
  if(!memberPlanAllowed(env,order.planId))throw new WixError(409,'Preisplan ist nicht für die freigegebene MEMBER-Automatik freigegeben.');
 }
 await dbRequest(env,'rpc/wix_receive_member_payment',{payment:notice},fetcher);
 return {status:'queued'};
}

// Bounded batches; leases recover after crashes. Each attempt obtains a fresh OAuth token.
export async function runMemberPaymentCycle(env,{fetcher=fetch,batchSize=1}={}){
 if(!memberProcessingEnabled(env))return {disabled:true,resolved:0,processed:0};
 const jobs=await dbRequest(env,'rpc/wix_claim_payment_notices',{source_site:env.WIX_SITE_ID,batch_size:Math.max(1,Math.min(batchSize,5))},fetcher);
 const notices=[];
 for(const job of jobs){
  let status='pending',message='Abruf vorübergehend fehlgeschlagen; Wiederholung vorgesehen.';
  try{
   const payment=await resolveEcommerceMemberPayment(env,{ecommerceOrderId:job.notice.ecommerce_order_id,notice:job.notice,model:job.notice.model==='FLEX'?'FLEX':'MEMBER'},{fetcher:memberReadFetcher(env,fetcher)});
   await persistVerifiedPayment(env,payment,fetcher);
   // Review events are not claimed by the ordinary positive-payment worker.
   // Apply their conservative access decision here, with the inbox lease still held.
   if(payment.status==='review')await processPermanentOrder(env,payment.order_id,{preview:false,cycleNumber:payment.cycle_number,fetcher});
   status=payment.status==='pending'?'pending':'processed';message='Verifizierter Zahlungsstand dauerhaft übernommen.';
  }catch(error){
   // Domain ambiguity is visible for review; transport/rate-limit failures retry.
   if(error instanceof PlanReview){
    status='review';message='Zahlungszuordnung benötigt Prüfung; keine neue Teilnahme freigegeben.';
   }else if(error instanceof WixError){
    message=error.message.slice(0,250);
   }else{
    message='Verarbeitung unterbrochen; Wiederholung vorgesehen.';
   }
  }
  await dbRequest(env,'rpc/wix_finish_payment_notice',{source_site:env.WIX_SITE_ID,receipt_id:job.event_id,lease:job.lease_token,result_status:status,result_message:message},fetcher);
  notices.push({eventId:job.event_id,status});
 }
 const payments=await reconcilePendingMemberPayments(env,{fetcher,batchSize});
 return {resolved:notices.length,notices,...payments};
}
