import {dbRequest} from './wix-server.js';
import {processPermanentOrder} from './permanent-wix-server.js';
export async function reconcilePendingMemberPayments(env,{fetcher=fetch,batchSize=3}={}) {
  if(env.WIX_MEMBER_PAYMENTS_ENABLED!=='true'||env.WIX_PERMANENT_PLANS_ENABLED!=='true')return {disabled:true,processed:0,outcomes:[]};
  const jobs=await dbRequest(env,'rpc/wix_claim_member_payments',{batch_size:Math.min(batchSize,5),source_site:env.WIX_SITE_ID},fetcher);
  const outcomes=await Promise.all(jobs.map(async job=>{
    let status='pending',message='Wix-/Datenbankabgleich vorübergehend fehlgeschlagen. Automatische Wiederholung.';
    try{
      const result=await processPermanentOrder(env,job.order_id,{preview:false,cycleNumber:job.cycle_number,fetcher});
      status=result.status==='imported'?'processed':['review','canceled'].includes(result.status)?'review':'pending';
      message=result.message??'';
    }catch{/* Retry remains durable; never log tokens or customer payloads. */}
    await dbRequest(env,'rpc/wix_finish_member_payment',{receipt_id:job.event_id,lease_token:job.lease_token,result_status:status,result_message:message},fetcher);
    return {eventId:job.event_id,status};
  }));
  return {processed:outcomes.length,outcomes};
}
