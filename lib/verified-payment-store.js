import {dbRequest} from './wix-server.js';
import {PlanReview} from './permanent-plans.js';

export async function persistVerifiedPayment(env,payment,fetcher=fetch){
 if(payment.status==='refunded'){
  const [prior]=await dbRequest(env,`wix_member_payment_events?site_id=eq.${env.WIX_SITE_ID}&event_id=eq.${payment.event_id}`,undefined,fetcher);
  if(prior){
   if(prior.order_id!==payment.order_id||prior.transaction_id!==payment.transaction_id
    ||prior.cycle_number!==payment.cycle_number||prior.status!==payment.status||prior.currency!==payment.currency
    ||Number(prior.amount)!==payment.amount||Number(prior.refunded_amount)!==payment.refunded_amount)
    throw new PlanReview('REFUND_CONFLICT','Erstattungskennung gehört zu einem widersprüchlichen Zahlungsnachweis.');
   payment={...payment,event_time:prior.event_time};
  }
 }
 return dbRequest(env,'rpc/wix_receive_member_payment',{payment},fetcher);
}
