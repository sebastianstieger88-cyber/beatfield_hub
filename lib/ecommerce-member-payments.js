import {memberPlanAllowed,permanentPlanAllowed} from './release-policy.js';
import {wixRequest,validId} from './wix-server.js';
import {PlanReview,berlinDate} from './permanent-plans.js';
import {PRICING_PLANS_APP,memberServicePeriod} from './wix-member-payments.js';

const reject=message=>{throw new PlanReview('ECOM_PAYMENT_REVIEW',message);};
const money=value=>{
  if(typeof value!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(value))reject('Betrag ist nicht eindeutig.');
  const amount=Number(value);if(!Number.isSafeInteger(Math.round(amount*100))||amount>1e8)reject('Betrag außerhalb des gültigen Bereichs.');
  return Math.round(amount*100);
};

// Inputs must be read through authenticated Wix APIs, not accepted from a
// webhook body. PENDING means a future contract here; the separate payment API
// is authoritative for the payment. No dates, cycles or customer IDs are guessed.
export function ecommerceMemberPayment({ecommerce,contract,transactions,order,siteId,notice,model='MEMBER'}) {
  if(!validId(siteId)||!validId(ecommerce?.id)||transactions?.orderId!==ecommerce.id)reject('Zahlung und eCommerce-Bestellung stimmen nicht überein.');
  const items=ecommerce.lineItems;
  if(items?.length!==1)reject('Gemischte oder mehrdeutige Bestellung benötigt Prüfung.');
  const item=items[0],sub=item.subscriptionInfo,ref=item.catalogReference;
  if(ref?.appId!==PRICING_PLANS_APP||ref.options?.type!=='PLAN'||item.quantity!==1)reject('Kein eindeutiger Preisplan-Kauf.');
  if(!validId(order?.id)||order.planId!==ref.catalogItemId||order.onEcom!==true||order.type!=='ONLINE'
    )reject('Passender MEMBER-Vertrag fehlt.');
  if(!validId(sub?.id)||contract?.id!==sub.id||!validId(contract.billingSubscriptionId)
    ||contract.billingSubscriptionId!==order.subscriptionId)reject('Abonnement und Preisplan-Vertrag stimmen nicht überein.');
  const cycle=sub.cycleNumber,terms=contract.subscriptionSettings;
  if(!['MEMBER','FLEX'].includes(model)||!Number.isInteger(cycle)||cycle<1||cycle>10000||terms?.frequency!=='WEEK'||terms.interval!==4
    ||berlinDate(terms.startDate)!==berlinDate(order.startDate))reject('Abrechnungszyklus oder Vertragsbeginn ist nicht eindeutig.');
  if(model==='MEMBER'&&(terms.autoRenewal!==true||!order.pricing?.subscription))reject('Wiederkehrender MEMBER-Vertrag fehlt.');
  if(model==='FLEX'&&(cycle!==1||terms.autoRenewal!==false||terms.billingCycles!==1||order.pricing?.subscription
    ||order.pricing?.singlePaymentForDuration?.unit!=='WEEK'||order.pricing.singlePaymentForDuration.count!==4))reject('Eindeutiger einmaliger FLEX-Vertrag fehlt.');
  if(cycle===1&&(!validId(order.formData?.submissionId)||ref.options.planOptions?.submissionId!==order.formData.submissionId))reject('Kaufformular und MEMBER-Vertrag stimmen nicht überein.');
  // The authenticated payment API can prove a full refund even after contract
  // cancellation, or when the signed update was lost. Keep the original paid
  // event immutable; use the actual refund ID for idempotent reconciliation.
  if(ecommerce.paymentStatus==='FULLY_REFUNDED'){
    const payments=transactions.payments,refunds=transactions.refunds;
    if(ecommerce.currency!=='EUR'||payments?.length!==1||!refunds?.length)reject('Vollerstattung ist nicht eindeutig.');
    const p=payments[0],d=p.regularPaymentDetails,amount=money(p.amount?.amount);
    if(!validId(p.id)||d?.status!=='REFUNDED'||d.offlinePayment===true||d.chargebacks?.length
      ||!validId(d.gatewayTransactionId)||!validId(d.paymentOrderId)||amount<=0
      ||amount!==money(ecommerce.priceSummary?.total?.amount))reject('Erstattete Transaktion ist nicht eindeutig.');
    let refunded=0;
    for(const refund of refunds){
      if(!validId(refund.id)||refund.summary?.pending!==false||!refund.transactions?.length)reject('Erstattung ist noch offen oder unvollständig.');
      let total=0;
      for(const tx of refund.transactions){
        if(tx.paymentId!==p.id||tx.refundStatus!=='SUCCEEDED')reject('Erstattung gehört nicht zur bestätigten Transaktion.');
        total+=money(tx.amount?.amount);
      }
      if(total!==money(refund.summary.refunded?.amount))reject('Erstattungsbeträge widersprechen sich.');
      refunded+=total;
    }
    if(refunded!==amount||!Number.isFinite(Date.parse(p.updatedDate)))reject('Keine vollständige bestätigte Erstattung.');
    if(notice&&(notice.ecommerce_order_id!==ecommerce.id||notice.transaction_id!==d.gatewayTransactionId
      ||notice.cashier_order_id!==d.paymentOrderId||notice.currency!=='EUR'||Math.round(notice.amount*100)!==amount))reject('Erstattung und gespeicherte Zahlungszustellung widersprechen sich.');
    const refund=[...refunds].sort((a,b)=>a.createdDate.localeCompare(b.createdDate)||a.id.localeCompare(b.id)).at(-1);
    return {site_id:siteId,event_id:refund.id,event_time:new Date(p.updatedDate).toISOString(),order_id:order.id,
      transaction_id:d.gatewayTransactionId,cycle_number:cycle,status:'refunded',amount:amount/100,refunded_amount:refunded/100,currency:'EUR',
      message:'Vollerstattung über authentifizierte Wix-eCommerce-APIs bestätigt; kein neuer Webhook-Empfang behauptet.'};
  }
  if(!['PENDING','ACTIVE'].includes(order.status)||order.pausePeriods?.length
    ||!['PENDING','ACTIVE'].includes(contract.status))reject('Passender aktiver oder zukünftiger MEMBER-Vertrag fehlt.');
  if(model==='MEMBER')memberServicePeriod(order,cycle);
  // Negative signed updates may revoke/review an existing period, but can never
  // create a positive entitlement. Bind them to the same API-verified contract,
  // order and transaction before placing them in the payment journal.
  const apiReview=Boolean(notice&&(transactions.refunds?.length||transactions.payments?.some(p=>p.regularPaymentDetails?.chargebacks?.length)));
  if(notice&&(notice.status!=='paid'||apiReview)){
    const p=transactions.payments?.find(p=>p.regularPaymentDetails?.gatewayTransactionId===notice.transaction_id);
    if(!p||notice.ecommerce_order_id!==ecommerce.id||notice.cashier_order_id!==p.regularPaymentDetails.paymentOrderId
      ||notice.currency!=='EUR'||money(p.amount?.amount)!==Math.round(notice.amount*100)
      ||!['paid','pending','failed','refunded','review'].includes(notice.status))reject('Negativer Zahlungsstand gehört nicht eindeutig zum Vertrag.');
    const expected={pending:['PENDING','AUTHORIZED','INITIALIZED','IN_PROCESS'],failed:['DECLINED','CANCELED','VOIDED'],refunded:['REFUNDED'],review:['PARTIALLY_REFUNDED','REFUNDED']};
    // A later API state must not be overwritten by an older signed update.
    if(!apiReview&&!expected[notice.status]?.includes(p.regularPaymentDetails.status))reject('Signierter und aktueller Zahlungsstand weichen ab; Prüfung erforderlich.');
    return {site_id:siteId,event_id:notice.event_id,event_time:notice.event_time,order_id:order.id,
      transaction_id:notice.transaction_id,cycle_number:cycle,status:apiReview?'review':notice.status,amount:notice.amount,
      refunded_amount:notice.status==='refunded'?notice.amount:0,currency:'EUR',message:'Signierter negativer Zahlungsstand mit authentifizierter Vertrags- und Transaktionszuordnung.'};
  }
  if(ecommerce.status!=='APPROVED'||ecommerce.paymentStatus!=='PAID'||ecommerce.currency!=='EUR')reject('Keine bestätigte EUR-Zahlung.');
  if(transactions.refunds?.length||transactions.payments?.length!==1)reject('Erstattung oder mehrere Zahlungen benötigen Prüfung.');
  const payment=transactions.payments[0],details=payment.regularPaymentDetails;
  const amount=money(payment.amount?.amount);
  if(model==='FLEX'&&amount===0){
    const quotes=order.pricing?.prices,quote=quotes?.[0]?.price,coupon=quote?.coupon;
    const subtotal=quote?money(quote.subtotal):0;
    const discount=ecommerce.appliedDiscounts?.find(d=>d.coupon?.id===coupon?.id)?.coupon;
    const reference=`free-ecom:${ecommerce.id}`;
    if(!validId(payment.id)||details?.status!=='APPROVED'||details.offlinePayment===true||details.chargebacks?.length
      ||money(ecommerce.priceSummary?.total?.amount)!==0||quotes?.length!==1||quote?.currency!=='EUR'
      ||money(quote.total)!==0||subtotal<=0||!validId(coupon?.id)||money(coupon.amount)!==subtotal
      ||money(quote.discount)!==subtotal||!discount||money(discount.amount?.amount)!==subtotal
      ||!Number.isFinite(Date.parse(payment.updatedDate)))reject('Kostenlose FLEX-Buchung und vollständiger Gutschein sind nicht eindeutig bestätigt.');
    if(notice&&(notice.ecommerce_order_id!==ecommerce.id||notice.transaction_id!==reference
      ||notice.amount!==0||notice.currency!=='EUR'||notice.status!=='paid'))reject('Gespeicherter Nachweis passt nicht zur kostenlosen Buchung.');
    return {site_id:siteId,event_id:payment.id,event_time:new Date(payment.updatedDate).toISOString(),order_id:order.id,
      transaction_id:reference,cycle_number:1,status:'paid',amount:0,refunded_amount:0,currency:'EUR',
      message:'Authentifizierte Wix-APIs bestätigen kostenlose FLEX-Buchung mit vollständigem Gutschein; keine Abbuchung und keine Cashier-Transaktion behauptet.'};
  }
  if(!validId(payment.id)||details?.status!=='APPROVED'||details.offlinePayment===true||details.chargebacks?.length
    ||!validId(details.gatewayTransactionId)||!validId(details.paymentOrderId))reject('Bestätigte Online-Transaktion fehlt.');
  if(amount<=0||amount!==money(ecommerce.priceSummary?.total?.amount))reject('Zahlung deckt den eindeutigen Bestellbetrag nicht ab.');
  if(notice&&(notice.ecommerce_order_id!==ecommerce.id||notice.transaction_id!==details.gatewayTransactionId
    ||notice.cashier_order_id!==details.paymentOrderId||notice.amount*100!==amount||notice.currency!=='EUR'||notice.status!=='paid'))reject('Signiertes Ereignis und aktueller Zahlungsstand widersprechen sich.');
  const time=notice?.event_time??payment.updatedDate;
  if(typeof time!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(time)||!Number.isFinite(Date.parse(time)))reject('Zahlungszeitpunkt fehlt.');
  return {site_id:siteId,event_id:notice?.event_id??payment.id,event_time:new Date(time).toISOString(),order_id:order.id,
    transaction_id:details.gatewayTransactionId,cycle_number:cycle,status:'paid',amount:amount/100,refunded_amount:0,currency:'EUR',
    message:notice?'Wix-Signatur und aktuelle eCommerce-APIs: Vertrag, Zyklus und Zahlung abgeglichen.':'Nachabgleich über authentifizierte Wix-eCommerce-APIs; kein signierter Webhook-Empfang behauptet.'};
}

// Read-only recovery path for an existing purchase. It cannot charge, refund,
// cancel or modify anything in Wix. Callers still control where proof is stored.
export async function resolveEcommerceMemberPayment(env,{ecommerceOrderId,pricingOrderId,notice,model='MEMBER'},{fetcher=fetch}={}) {
  if(!validId(ecommerceOrderId))reject('Ungültige eCommerce-Bestellkennung.');
  const {order:ecommerce}=await wixRequest(env,`/ecom/v1/orders/${ecommerceOrderId}`,undefined,fetcher);
  if(ecommerce?.lineItems?.length!==1)reject('Keine eindeutige einzelne MEMBER-Bestellung.');
  const item=ecommerce.lineItems[0],contractId=item.subscriptionInfo?.id;
  if(!(model==='FLEX'?permanentPlanAllowed:memberPlanAllowed)(env,item.catalogReference?.catalogItemId)
    ||(model==='FLEX'&&env.WIX_FLEX_IMPORTS_ENABLED==='false'))reject(model==='FLEX'?'Preisplan ist nicht für die freigegebene FLEX-Automatik freigegeben.':'Preisplan ist nicht für die freigegebene MEMBER-Automatik freigegeben.');
  if(!validId(contractId)||item.catalogReference?.appId!==PRICING_PLANS_APP)reject('MEMBER-Abonnement fehlt.');
  const [{subscriptionContract:contract},{orderTransactions:transactions}]=await Promise.all([
    wixRequest(env,`/ecom/subscription-contracts/v1/subscription-contracts/${contractId}`,undefined,fetcher),
    wixRequest(env,`/ecom/v1/payments/orders/${ecommerceOrderId}`,undefined,fetcher),
  ]);
  let order;
  if(pricingOrderId){
    if(!validId(pricingOrderId))reject('Ungültige Preisplan-Bestellkennung.');
    ({order}=await wixRequest(env,`/pricing-plans/v2/orders/${pricingOrderId}?fieldSet=FULL`,undefined,fetcher));
  }else{
    const planId=item.catalogReference.catalogItemId;
    if(!validId(planId))reject('Preisplankennung fehlt.');
    const matches=[];
    for(let offset=0;offset<1000;offset+=50){
      const page=await wixRequest(env,`/pricing-plans/v2/orders?planIds=${planId}&limit=50&offset=${offset}`,undefined,fetcher);
      if(!Array.isArray(page.orders))reject('Preisplanliste konnte nicht geprüft werden.');
      matches.push(...page.orders.filter(o=>o.subscriptionId===contract.billingSubscriptionId&&o.planId===planId));
      if(page.orders.length<50)break;
      if(offset===950)reject('Zu viele Verträge für einen eindeutigen automatischen Abgleich.');
    }
    if(matches.length!==1)reject('Abonnement gehört nicht eindeutig zu genau einem Preisplan-Vertrag.');
    ({order}=await wixRequest(env,`/pricing-plans/v2/orders/${matches[0].id}?fieldSet=FULL`,undefined,fetcher));
  }
  const payment=ecommerceMemberPayment({ecommerce,contract,transactions,order,siteId:env.WIX_SITE_ID,notice,model});
  return {...payment,ecommerce_order_id:ecommerce.id,cashier_order_id:transactions.payments[0].regularPaymentDetails.paymentOrderId,model};
}

// Recover only an exact buyer/plan/cycle purchase. Search is a read operation;
// form and subscription IDs are still corroborated by the full resolver.
export async function discoverPlanPayment(env,{order,model,cycleNumber=1},{fetcher=fetch}={}){
 if(!validId(order.buyer?.memberId)||!validId(order.planId)||!permanentPlanAllowed(env,order.planId))reject('Eindeutiger Käufer oder Preisplan fehlt.');
 const matches=[];let cursor;
 for(let page=0;page<5;page++){
  const search=cursor?{cursorPaging:{limit:50,cursor}}:{filter:{'buyerInfo.memberId':order.buyer.memberId,
   'lineItems.catalogReference.catalogItemId':{$hasSome:[order.planId]}},cursorPaging:{limit:50}};
  const result=await wixRequest(env,'/ecom/v1/orders/search',{search},fetcher);
  for(const candidate of result.orders??[]){
   const item=candidate.lineItems?.[0];
   if(candidate.lineItems?.length===1&&item.catalogReference?.appId===PRICING_PLANS_APP
    &&item.catalogReference.catalogItemId===order.planId&&item.subscriptionInfo?.cycleNumber===cycleNumber
    &&(cycleNumber!==1||item.catalogReference.options?.planOptions?.submissionId===order.formData?.submissionId))matches.push(candidate.id);
  }
  if(!result.metadata?.hasNext)break;
  cursor=result.metadata.cursors?.next;if(!cursor||page===4)reject('Zahlungssuche ist nicht vollständig.');
 }
 if(matches.length===0)return null;
 if(matches.length!==1)reject('Mehrere passende Käufe; keine automatische Zusammenführung.');
 return resolveEcommerceMemberPayment(env,{ecommerceOrderId:matches[0],pricingOrderId:order.id,model},{fetcher});
}
