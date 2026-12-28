import {memberPlanAllowed} from './release-policy.js';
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
export function ecommerceMemberPayment({ecommerce,contract,transactions,order,siteId,notice}) {
  if(!validId(siteId)||!validId(ecommerce?.id)||transactions?.orderId!==ecommerce.id)reject('Zahlung und eCommerce-Bestellung stimmen nicht überein.');
  const items=ecommerce.lineItems;
  if(items?.length!==1)reject('Gemischte oder mehrdeutige Bestellung benötigt Prüfung.');
  const item=items[0],sub=item.subscriptionInfo,ref=item.catalogReference;
  if(ref?.appId!==PRICING_PLANS_APP||ref.options?.type!=='PLAN'||item.quantity!==1)reject('Kein eindeutiger Preisplan-Kauf.');
  if(!validId(order?.id)||order.planId!==ref.catalogItemId||order.onEcom!==true||order.type!=='ONLINE'
    ||!['PENDING','ACTIVE'].includes(order.status)||order.pausePeriods?.length)reject('Passender aktiver oder zukünftiger MEMBER-Vertrag fehlt.');
  if(!validId(sub?.id)||contract?.id!==sub.id||!validId(contract.billingSubscriptionId)
    ||contract.billingSubscriptionId!==order.subscriptionId||!['PENDING','ACTIVE'].includes(contract.status))reject('Abonnement und Preisplan-Vertrag stimmen nicht überein.');
  const cycle=sub.cycleNumber,terms=contract.subscriptionSettings;
  if(!Number.isInteger(cycle)||cycle<1||cycle>10000||terms?.frequency!=='WEEK'||terms.interval!==4
    ||terms.autoRenewal!==true||berlinDate(terms.startDate)!==berlinDate(order.startDate))reject('Abrechnungszyklus oder Vertragsbeginn ist nicht eindeutig.');
  if(cycle===1&&(!validId(order.formData?.submissionId)||ref.options.planOptions?.submissionId!==order.formData.submissionId))reject('Kaufformular und MEMBER-Vertrag stimmen nicht überein.');
  memberServicePeriod(order,cycle);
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
  if(!validId(payment.id)||details?.status!=='APPROVED'||details.offlinePayment===true||details.chargebacks?.length
    ||!validId(details.gatewayTransactionId)||!validId(details.paymentOrderId))reject('Bestätigte Online-Transaktion fehlt.');
  const amount=money(payment.amount?.amount);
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
export async function resolveEcommerceMemberPayment(env,{ecommerceOrderId,pricingOrderId,notice},{fetcher=fetch}={}) {
  if(!validId(ecommerceOrderId))reject('Ungültige eCommerce-Bestellkennung.');
  const {order:ecommerce}=await wixRequest(env,`/ecom/v1/orders/${ecommerceOrderId}`,undefined,fetcher);
  if(ecommerce?.lineItems?.length!==1)reject('Keine eindeutige einzelne MEMBER-Bestellung.');
  const item=ecommerce.lineItems[0],contractId=item.subscriptionInfo?.id;
  if(!memberPlanAllowed(env,item.catalogReference?.catalogItemId))reject('Preisplan ist nicht für die kontrollierte TRAIN-MEMBER-Automatik freigegeben.');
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
    for(let offset=0;offset<1000;offset+=100){
      const page=await wixRequest(env,`/pricing-plans/v2/orders?planIds=${planId}&limit=100&offset=${offset}`,undefined,fetcher);
      if(!Array.isArray(page.orders))reject('Preisplanliste konnte nicht geprüft werden.');
      matches.push(...page.orders.filter(o=>o.subscriptionId===contract.billingSubscriptionId&&o.planId===planId));
      if(page.orders.length<100)break;
      if(offset===900)reject('Zu viele Verträge für einen eindeutigen automatischen Abgleich.');
    }
    if(matches.length!==1)reject('Abonnement gehört nicht eindeutig zu genau einem Preisplan-Vertrag.');
    ({order}=await wixRequest(env,`/pricing-plans/v2/orders/${matches[0].id}?fieldSet=FULL`,undefined,fetcher));
  }
  return ecommerceMemberPayment({ecommerce,contract,transactions,order,siteId:env.WIX_SITE_ID,notice});
}
