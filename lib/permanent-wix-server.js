import {permanentPlanAllowed} from './release-policy.js';
import {berlinDate, selectRule, planOrder} from './permanent-plans.js';
import {dbRequest, wixRequest, resolveWixPlanOrder, resolveWixBuyer, validId, WixError} from './wix-server.js';
import {memberServicePeriod,reconcileMemberPayments,memberEffectiveEnd,freeMemberEvidence} from './wix-member-payments.js';
import {discoverPlanPayment} from './ecommerce-member-payments.js';
import {memberReadFetcher} from './member-read-access.js';
import {persistVerifiedPayment} from './verified-payment-store.js';

export const permanentEnabled = env => env.WIX_PERMANENT_PLANS_ENABLED === 'true';
export async function permanentContext(env, fetcher = fetch) {
  const [rules,locations,courses,seasons,links] = await Promise.all([
    dbRequest(env,`wix_plan_rules?site_id=eq.${env.WIX_SITE_ID}&order=valid_from.desc`,undefined,fetcher),
    dbRequest(env,'training_locations?order=name',undefined,fetcher),
    dbRequest(env,'courses?select=id,name,weekday,location_id,capacity_override',undefined,fetcher),
    dbRequest(env,'seasons?select=id,name,start_date,end_date,status&order=start_date.desc',undefined,fetcher),
    dbRequest(env,'season_locations?select=season_id,location_id',undefined,fetcher),
  ]);
  return {rules,locations,courses,seasons:links.flatMap(link => seasons.filter(s => s.id === link.season_id).map(s => ({...s,location_id:link.location_id}))),seasonOptions:seasons};
}
export async function permanentDecision(env, id, {fetcher = fetch, includeDraft = false,cycleNumber,recoverPayment=false} = {}) {
  const order = await resolveWixPlanOrder(env,id,fetcher);
  const context = await permanentContext(env,fetcher);
  let date,automaticPeriod,periodError;
  const automatic=env.WIX_MEMBER_PAYMENTS_ENABLED==='true' && Boolean(order.pricing?.subscription);
  const cycle=cycleNumber??order.currentCycle?.index??(order.status==='PENDING'?1:null);
  if(automatic){try{automaticPeriod=memberServicePeriod(order,cycle);}catch(error){periodError=error;}}
  try {date=automaticPeriod?.start??berlinDate(order.currentCycle?.startedDate ?? order.startDate);}
  catch(error) { return {context,order,decision:{status:'review',code:error.code??'PERIOD_MISSING',message:error.message??'Wix-Leistungsbeginn fehlt.',order_id:order.id,offer_id:order.planId}}; }
  let rule;
  try { rule = selectRule(context.rules,env.WIX_SITE_ID,order.planId,date,{includeDraft}); }
  catch(error) { return {context,order,decision:{status:'review',code:error.code,message:error.message,order_id:order.id,offer_id:order.planId}}; }
  if (!rule && !includeDraft) {
    let draft;
    try {draft=selectRule(context.rules,env.WIX_SITE_ID,order.planId,date,{includeDraft:true});}
    catch(error){return {context,order,decision:{status:'review',code:error.code,message:error.message,order_id:order.id,offer_id:order.planId}};}
    if(draft)return {context,order,rule:draft,decision:{status:'review',code:'RULE_INACTIVE',message:'Dauerhafte Zuordnung ist noch nicht freigegeben. Keine Verwendung der historischen Season-Zuordnung.',order_id:order.id,offer_id:order.planId}};
  }
  if (!rule) return {context,order,rule:null,decision:{status:'review',code:'RULE_MISSING',message:'Keine passende dauerhafte Zuordnung für diesen Leistungszeitraum.',order_id:order.id,offer_id:order.planId}};
  const [contact,corrections,evidenceRows,memberships,paymentEvents,bookingLinks] = await Promise.all([
    resolveWixBuyer(env,order.buyer,fetcher),
    dbRequest(env,`wix_period_corrections?site_id=eq.${env.WIX_SITE_ID}&order_id=eq.${order.id}&wix_period_start=eq.${date}`,undefined,fetcher),
    dbRequest(env,`wix_payment_evidence?site_id=eq.${env.WIX_SITE_ID}&order_id=eq.${order.id}`,undefined,fetcher),
    dbRequest(env,`wix_memberships?site_id=eq.${env.WIX_SITE_ID}&order_id=eq.${order.id}`,undefined,fetcher),
    automatic ? dbRequest(env,`wix_member_payment_events?site_id=eq.${env.WIX_SITE_ID}&order_id=eq.${order.id}&order=event_time.asc`,undefined,fetcher):[],
    dbRequest(env,`wix_booking_links?site_id=eq.${env.WIX_SITE_ID}&order_id=eq.${order.id}`,undefined,fetcher),
  ]);
  let submission;
  if (rule.day_source === 'form' && order.formData?.submissionData?.[rule.field_key] === undefined && validId(order.formData?.submissionId)) {
    try {
      ({submission} = await wixRequest(env,`/form-submission-service/v4/submissions/${order.formData.submissionId}`,undefined,fetcher,'Wix-Formularantwort'));
    } catch (error) {
      // Missing permissions or unavailable submissions are reviewable, never a default day.
      if (![403,404].includes(error.upstreamStatus)) throw error;
    }
  }
  const correction = corrections[0];
  if(periodError&&!correction)return {context,order,rule,correctionKey:date,cycleNumber:cycle,decision:{status:'review',code:periodError.code??'PERIOD_MISSING',message:periodError.message,order_id:order.id,offer_id:order.planId}};
  const periodStart = correction?.service_start ?? date;
  const row = evidenceRows.find(e => e.period_start === periodStart);
  let autoEvidence=automatic ? reconcileMemberPayments(order,paymentEvents,{cycleNumber:cycle,period:{start:periodStart}}):null;
  if(automatic&&!row&&autoEvidence?.status==='pending')autoEvidence=freeMemberEvidence(order,cycle,{start:periodStart})??autoEvidence;
  // Absence of an automatic payment is not a reason to discard an explicit
  // administrative proof. An actual refund or discrepancy always requires review.
  let evidence=autoEvidence && autoEvidence.status!=='pending' ? autoEvidence : row ? {...row,amount:row.amount === null ? null : Number(row.amount),verified:true}:autoEvidence;
  let recoveredPayment;
  if(recoverPayment&&env.WIX_ECOM_RECOVERY_ENABLED==='true'&&order.onEcom===true
    &&((rule.model==='MEMBER'&&automatic&&(!evidence||evidence.status==='pending'))
     ||(rule.model==='FLEX'&&env.WIX_FLEX_IMPORTS_ENABLED!=='false'&&order.lastPaymentStatus==='PENDING'))){
   recoveredPayment=await discoverPlanPayment(env,{order,model:rule.model,cycleNumber:cycle??1},{fetcher:memberReadFetcher(env,fetcher)});
   if(recoveredPayment)evidence={verified:true,source:rule.model==='MEMBER'?'wix_cashier':'wix_ecommerce',
    ...recoveredPayment,reference:recoveredPayment.transaction_id,period_start:periodStart};
  }
  const membership=memberships[0];
  const bookingLink=bookingLinks.find(link=>link.period_start===periodStart);
  const linked=bookingLink ? (await dbRequest(env,`season_bookings?id=eq.${bookingLink.season_booking_id}&select=id,full_name,phone`,undefined,fetcher))[0]:null;
  const beneficiary=linked??(membership?.customer_key?.startsWith('booking-person:')?membership:null);
  const savedDays=membership && periodStart>membership.period_start ? membership.next_days??membership.days : undefined;
  const full_name = [contact?.info?.name?.first,contact?.info?.name?.last].filter(Boolean).join(' ').trim();
  const decision = planOrder({order,rule,seasons:context.seasons,courses:context.courses,submission,
    contact:{full_name:beneficiary?.full_name??full_name,phone:beneficiary?.phone??contact?.primaryInfo?.phone ?? contact?.info?.phones?.items?.[0]?.phone ?? ''},evidence,
    identityOverride:membership?.customer_key??bookingLink?.customer_key,
    daysOverride:correction?.days ?? savedDays,
    periodOverride:correction ? {start:correction.service_start,end:correction.service_end} : automaticPeriod??undefined});
  return {context,order,rule,decision,correctionKey:date,cycleNumber:cycle,calculatedPeriod:automaticPeriod,recoveredPayment};
}
export async function processPermanentOrder(env,id,{preview = true,fetcher = fetch,cycleNumber} = {}) {
  const result = await permanentDecision(env,id,{fetcher,includeDraft:preview,cycleNumber,recoverPayment:!preview});
  if (preview) return {preview:true,...result.decision,form:{form_id:result.order.formData?.formId??null,submission_id:result.order.formData?.submissionId??null,
    available_field_keys:Object.keys(result.order.formData?.submissionData??{}),selected_answer:result.rule?.field_key?result.order.formData?.submissionData?.[result.rule.field_key]??null:null},
    correction_key:result.correctionKey,cycle_number:result.cycleNumber,calculated_service_period:result.calculatedPeriod,
    rule:result.rule ? {id:result.rule.id,label:result.rule.label,active:result.rule.active,verified:!!result.rule.verified_at} : null};
  if (!permanentPlanAllowed(env,result.order.planId)) throw new WixError(409,'Dieser Preisplan ist für die freigegebene Preisplan-Verarbeitung nicht freigegeben.');
  if (result.rule?.model==='FLEX' && env.WIX_FLEX_IMPORTS_ENABLED==='false') throw new WixError(409,'FLEX-Übernahme ist deaktiviert.');
  if (result.rule?.model==='MEMBER' && env.WIX_MEMBER_PAYMENTS_ENABLED==='false') throw new WixError(409,'MEMBER-Übernahme ist deaktiviert.');
  if (!permanentEnabled(env)) throw new WixError(409,'Dauerhafte Importe sind noch nicht freigegeben. Bitte zuerst die Vorschau prüfen.');
  if (result.decision.status !== 'review' && !result.rule?.active) throw new WixError(409,'Keine aktive dauerhafte Regel.');
  if(result.recoveredPayment){
    const p=result.recoveredPayment;
    await persistVerifiedPayment(env,p,fetcher);
    if(p.status==='paid')await dbRequest(env,'rpc/wix_receive_payment_notice',{source_site:env.WIX_SITE_ID,incoming:{
      event_id:p.event_id,event_time:p.event_time,ecommerce_order_id:p.ecommerce_order_id,cashier_order_id:p.cashier_order_id,
      transaction_id:p.transaction_id,amount:p.amount,currency:p.currency,status:p.status,model:p.model,source:'authenticated_api'}},fetcher);
  }
  if(env.WIX_MEMBER_PAYMENTS_ENABLED==='true'&&result.order.pricing?.subscription){
    const o=result.order,today=berlinDate(new Date().toISOString());
    const paused=o.status==='PAUSED'||o.pausePeriods?.some(p=>p.status==='ACTIVE'&&p.pauseDate&&berlinDate(p.pauseDate)<=today);
    const canceled=o.autoRenewCanceled||o.cancellation?.effectiveAt==='NEXT_PAYMENT_DATE';
    const state=paused?'paused':o.status==='ENDED'||(o.status==='CANCELED'&&!canceled)?'ended':canceled?'cancel_at_end':'active';
    const inclusiveEnd=memberEffectiveEnd(o);
    await dbRequest(env,'rpc/wix_update_membership_access',{snapshot:{site_id:env.WIX_SITE_ID,order_id:o.id,status:state,
      source_updated_at:o.updatedDate,effective_end:inclusiveEnd,immediate:o.cancellation?.effectiveAt==='IMMEDIATELY',
      requested_at:o.cancellation?.requestedDate??null,
      refunded:result.decision.payment?.status==='refunded'}},fetcher);
  }
  if(result.rule?.model==='MEMBER'&&result.decision.payment?.source==='wix_cashier' && ['paid','free'].includes(result.decision.payment.status)) {
    await dbRequest(env,'rpc/wix_confirm_member_payment',{proof:{...result.decision.payment,site_id:env.WIX_SITE_ID}},fetcher);
  }
  if(result.decision.payment?.source==='wix_order_free'){
    await dbRequest(env,'rpc/wix_confirm_free_member_period',{proof:{...result.decision.payment,site_id:env.WIX_SITE_ID}},fetcher);
  }
  let startedOn=null;
  try {startedOn=berlinDate(result.order.startDate);}catch{}
  return dbRequest(env,'rpc/wix_apply_permanent_plan',{incoming:{...result.decision,site_id:env.WIX_SITE_ID,
    source_updated_at:result.order.updatedDate,started_on:startedOn,
    member_id:result.order.buyer?.memberId??null,contact_id:result.order.buyer?.contactId??null,
    effective_end:memberEffectiveEnd(result.order),
    auto_renew_canceled:result.order.autoRenewCanceled === true}},fetcher);
}
