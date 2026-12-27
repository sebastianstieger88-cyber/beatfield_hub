import {dbRequest,validId,WixError} from './wix-server.js';
import {resolveEcommerceMemberPayment} from './ecommerce-member-payments.js';
import {processPermanentOrder} from './permanent-wix-server.js';
import {memberReadFetcher} from './member-read-access.js';

export const manualMemberWritesReleased=false;
export const memberReviewLabels={mapping:'Zuordnung offen',season:'Season prüfen',failed:'Zahlung fehlgeschlagen',refunded:'Erstattet',review:'Prüfung erforderlich',processing:'Zahlung da · Übernahme offen',pending:'Zahlung ausstehend',confirmed:'Übernommen',paused:'Pausiert',ended:'Beendet'};
export function memberReviewRows({memberships=[],events=[],reviews=[],entitlements=[],seasons=[]}={}){
 const orders=new Set([...memberships,...events,...reviews,...entitlements].map(r=>r.order_id));
 return [...orders].filter(Boolean).map(orderId=>{
  const member=memberships.find(m=>m.order_id===orderId);
  const payments=events.filter(e=>e.order_id===orderId);
  const cycle=Math.max(0,...payments.map(e=>e.cycle_number??0));
  const latest=new Map();for(const e of payments.filter(e=>(e.cycle_number??0)===cycle)){
   const prior=latest.get(e.transaction_id);if(!prior||e.event_time>prior.event_time||(e.event_time===prior.event_time&&['refunded','review'].includes(e.status)))latest.set(e.transaction_id,e);
  }
  const current=[...latest.values()].sort((a,b)=>String(b.event_time).localeCompare(String(a.event_time)));
  const bad=current.find(e=>['refunded','review'].includes(e.status));
  const paid=current.filter(e=>e.status==='paid');
  const event=bad??paid[0]??current[0];
  const entitlement=entitlements.filter(e=>e.order_id===orderId).sort((a,b)=>b.period_start.localeCompare(a.period_start))[0];
  const review=reviews.find(r=>r.order_id===orderId&&r.status==='review'&&(!r.decision?.period?.start||!entitlement||r.decision.period.start>=entitlement.period_start));
  const code=review?.decision?.code??'';
  let status='pending',message='Noch kein bestätigter Zahlungsnachweis für die aktuelle Periode.';
  if(event?.status==='refunded'){status='refunded';message='Erstattung prüfen; frühere Buchungen bleiben als Historie erhalten.';}
  else if(event?.status==='review'||paid.length>1||current.some(e=>e.currency!=='EUR')){status='review';message='Zahlungsdaten sind widersprüchlich oder mehrere Transaktionen wurden bezahlt.';}
  else if(/^(SEASON_|PERIOD_|CONTRACT_END)/.test(code)){status='season';message=review.decision.message;}
  else if(/^(RULE_|COURSE_|FORM_|DAYS_|LOCATION_)/.test(code)){status='mapping';message=review.decision.message;}
  else if(review){status='review';message=review.decision?.message??'Import benötigt Prüfung.';}
  else if(member?.status==='paused'){status='paused';message='Vertrag pausiert; keine neue Teilnahme freigeben.';}
  else if(member?.status==='ended'){status='ended';message='Vertrag beendet.';}
  else if(event?.status==='failed'){status='failed';message='Für die aktuelle Periode liegt keine erfolgreiche Zahlung vor.';}
  else if(entitlement?.status==='confirmed'&&(!event||(event.status==='paid'&&entitlement.payment_reference===event.transaction_id))){status='confirmed';message='Zahlung und Season-Teilnahme sind zugeordnet.';}
  else if(event?.status==='paid'){status='processing';message=event.processing_status==='pending'?'Zahlung liegt vor; die Übernahme steht noch aus.':'Zahlung liegt vor; Season-Teilnahme bitte prüfen.';}
  return {orderId,name:member?.full_name??'Noch kein Teilnehmer zugeordnet',package:member?.package_type??'MEMBER',status,label:memberReviewLabels[status],message,code,
   cycle:cycle||null,amount:event?.amount??entitlement?.paid_amount??null,currency:event?.currency??'EUR',periodStart:entitlement?.period_start??member?.period_start??null,
   season:seasons.find(s=>s.id===entitlement?.season_id)?.name??'Noch nicht zugeordnet',updatedAt:event?.event_time??review?.updated_at??member?.source_updated_at??''};
 });
}

// Every Wix request remains GET-only. The preview overlays verified API evidence
// in memory; it never creates a receipt, changes a mapping or grants attendance.
export async function manualMemberReconcile(env,{ecommerceOrderId,pricingOrderId,preview=true},{fetcher=fetch,allowCommit=false}={}){
 if(!validId(ecommerceOrderId)||(pricingOrderId&&!validId(pricingOrderId)))throw new WixError(400,'Gültige eCommerce-Bestell-ID und optional Preisplan-Bestell-ID angeben.');
 if(!preview&&!allowCommit)throw new WixError(409,'Manuelle Übernahme ist noch nicht freigegeben. Die Prüfung bleibt schreibfrei.');
 const payment=await resolveEcommerceMemberPayment(env,{ecommerceOrderId,pricingOrderId},{fetcher:memberReadFetcher(env,fetcher)});
 const calculationEnv={...env,WIX_MEMBER_PAYMENTS_ENABLED:'true',WIX_PERMANENT_PLANS_ENABLED:'true'};
 const overlay=async(url,options)=>{
  const response=await fetcher(url,options);
  if(new URL(url).pathname==='/rest/v1/wix_member_payment_events'&&options.method==='GET'&&response.ok){
   const existing=await response.json();
   // Preserve later refunds/discrepancies; do not overwrite existing evidence.
   return new Response(JSON.stringify([...existing,payment]),{status:200,headers:{'Content-Type':'application/json'}});
  }
  return response;
 };
 const decision=await processPermanentOrder(calculationEnv,payment.order_id,{preview:true,fetcher:overlay,cycleNumber:payment.cycle_number});
 if(preview)return {preview:true,writes:false,canCommit:false,payment:{orderId:payment.order_id,ecommerceOrderId,cycle:payment.cycle_number,amount:payment.amount,currency:payment.currency,source:'authenticated-wix-api'},decision};
 if(decision.status!=='confirmed'||!decision.rule?.active)throw new WixError(409,decision.message??'Zuordnung muss zuerst geprüft und freigegeben werden.');
 // Separate release gate above; process just this one order, never a batch worker.
 await dbRequest(env,'rpc/wix_receive_member_payment',{payment},fetcher);
 const result=await processPermanentOrder(calculationEnv,payment.order_id,{preview:false,fetcher,cycleNumber:payment.cycle_number});
 return {preview:false,result};
}
