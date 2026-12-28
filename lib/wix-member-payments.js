import {importSPKI,jwtVerify} from 'jose';
import {berlinDate,PlanReview} from './permanent-plans.js';
import {WixError,validId} from './wix-server.js';
export const PRICING_PLANS_APP='1522827f-c56c-a5c9-2ac9-00f9e6ae12d3';
export const ECOMMERCE_PAYMENTS_APP='1380b703-ce81-ff05-f115-39571d94dfcd';
export const PAYMENT_EVENT='com.wix.payment.api.pay.v3.PaymentEvent';
const fail=(code,message)=>{throw new PlanReview(code,message);};
const timestamp=value=>typeof value==='string' && /(Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value));
export async function verifyPaymentWebhook(raw,env) {
  if(!env.WIX_PAYMENTS_PUBLIC_KEY || !env.WIX_WEBHOOK_INSTANCE_ID)throw new WixError(503,'Wix-Zahlungswebhook ist noch nicht eingerichtet.');
  if(typeof raw!=='string' || Buffer.byteLength(raw)>131072)throw new WixError(400,'Zahlungswebhook muss ein begrenztes signiertes JWT enthalten.');
  let payload;
  try {
    const key=await importSPKI(env.WIX_PAYMENTS_PUBLIC_KEY.replace(/\\n/g,'\n'),'RS256');
    ({payload}=await jwtVerify(raw.trim(),key,{algorithms:['RS256'],clockTolerance:30}));
  } catch {throw new WixError(401,'Wix-Zahlungsereignis konnte nicht verifiziert werden.');}
  let envelope=payload.data;
  if(typeof envelope==='string'){try{envelope=JSON.parse(envelope);}catch{throw new WixError(400,'Ungültige signierte Wix-Hülle.');}}
  // The documented non-SDK envelope contains a stringified event data member.
  if(!envelope || typeof envelope!=='object' || envelope.instanceId!==env.WIX_WEBHOOK_INSTANCE_ID || envelope.eventType!==PAYMENT_EVENT)
    throw new WixError(401,'Zahlungsereignis gehört nicht zur eingerichteten Wix-App-Installation.');
  let event;
  try {event=typeof envelope.data==='string'?JSON.parse(envelope.data):envelope.data;}catch {throw new WixError(400,'Ungültige Zahlungsereignisdaten.');}
  if(event?.wixAppId===ECOMMERCE_PAYMENTS_APP){
    const body=event[{TRANSACTION_CREATED:'transactionCreatedEvent',TRANSACTION_UPDATED:'transactionUpdatedEvent',TRANSACTION_STATUS_CHANGED:'transactionStatusChangedEvent'}[event.eventType]];
    const t=body?.transaction,o=body?.order;
    if(!validId(event.id)||!timestamp(event.eventTime)||!validId(o?.wixAppOrderId)||!validId(o?.id)||!validId(t?.id))return fail('PAYMENT_EVENT','Unvollständiges eCommerce-Zahlungsereignis.');
    if(o.test===true||t.sandbox===true)return fail('PAYMENT_EVENT','Testereignis darf keine echte MEMBER-Teilnahme freigeben.');
    const statuses={APPROVED:'paid',DECLINED:'failed',CANCELED:'failed',VOIDED:'failed',REFUNDED:'refunded',PARTIALLY_REFUNDED:'review',PENDING:'pending',AUTHORIZED:'pending',INITIALIZED:'pending',IN_PROCESS:'pending'};
    if(!statuses[t.status]||t.amount?.currency!=='EUR')return fail('PAYMENT_EVENT','Unbekannter Zahlungsstatus oder Währung.');
    return {requiresEcommerceResolution:true,ecommerce_order_id:o.wixAppOrderId,cashier_order_id:o.id,
      event_id:event.id,event_time:new Date(event.eventTime).toISOString(),transaction_id:t.id,
      amount:cents(t.amount?.amount)/100,currency:t.amount?.currency,status:statuses[t.status]};
  }
  if(event?.wixAppId!==PRICING_PLANS_APP)return {ignored:true,message:'Verifiziertes Zahlungsereignis gehört nicht zu Pricing Plans.'};
  return normalizeCashierEvent(event,env.WIX_SITE_ID);
}
function cents(value) {
  if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1e8||Math.abs(value*100-Math.round(value*100))>1e-5)
    return fail('PAYMENT_AMOUNT','Zahlungsbetrag ist nicht centgenau.');
  return Math.round(value*100);
}
export function normalizeCashierEvent(event,siteId) {
  if(event?.wixAppId!==PRICING_PLANS_APP)return fail('PAYMENT_APP','Zahlungsereignis gehört nicht zu Wix Pricing Plans.');
  if(!validId(event.id)||!timestamp(event.eventTime))return fail('PAYMENT_EVENT','Eindeutige Ereignis-ID oder Ereigniszeit fehlt.');
  const fields={TRANSACTION_CREATED:'transactionCreatedEvent',TRANSACTION_UPDATED:'transactionUpdatedEvent',TRANSACTION_STATUS_CHANGED:'transactionStatusChangedEvent',REFUND_STATUS_CHANGED:'refundStatusChangedEvent'};
  const body=event[fields[event.eventType]];
  const transaction=body?.transaction,order=body?.order;
  if(!body||!validId(order?.wixAppOrderId)||typeof transaction?.id!=='string'||!transaction.id||transaction.id.length>200)
    return fail('PAYMENT_EVENT','Zahlungsereignis enthält keine eindeutige Bestellung und Transaktion.');
  const cycle=transaction.recurringPaymentDetails?.cycleNumber;
  const amount=cents(transaction.amount?.amount),currency=transaction.amount?.currency;
  const refunded=transaction.refundedAmount ? cents(transaction.refundedAmount.amount):0;
  let status=transaction.status==='APPROVED'?'paid':['DECLINED','CANCELED','VOIDED'].includes(transaction.status)?'failed':transaction.status==='REFUNDED'?'refunded':'pending';
  if(transaction.status==='PARTIALLY_REFUNDED'||refunded>0)status=refunded===amount?'refunded':'review';
  const reviewReasons=[];
  if(!Number.isInteger(cycle)||cycle<1||cycle>10000)reviewReasons.push('Periodennummer fehlt oder ist keine bezahlbare MEMBER-Periode.');
  if(currency!=='EUR')reviewReasons.push('Währung ist nicht EUR.');
  if(transaction.refundedAmount&&transaction.refundedAmount.currency!==currency)reviewReasons.push('Erstattungswährung stimmt nicht überein.');
  if(order.test===true||transaction.sandbox===true)reviewReasons.push('Testzahlung: keine produktive Teilnahme freischalten.');
  if(status==='review')reviewReasons.push('Teilweise Erstattung muss manuell geprüft werden.');
  // A refund event without the aggregate transaction being updated is retained
  // for review; do not incorrectly re-confirm the original approved transaction.
  if(event.eventType==='REFUND_STATUS_CHANGED') {status='review';reviewReasons.push('Erstattungsereignis: Vertragsberechtigung prüfen.');}
  return {site_id:siteId,event_id:event.id,event_time:new Date(event.eventTime).toISOString(),order_id:order.wixAppOrderId,
    transaction_id:transaction.id,cycle_number:Number.isInteger(cycle)?cycle:null,status:reviewReasons.length?'review':status,
    amount:amount/100,refunded_amount:refunded/100,currency,contact_id:order.contactId??null,
    message:reviewReasons.join(' ')||'Wix-Zahlungssignal verifiziert.'};
}
function addCalendarDays(date,days) {const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
export function memberEffectiveEnd(order){
  const end=order.endDate??((order.autoRenewCanceled||order.cancellation?.effectiveAt==='NEXT_PAYMENT_DATE')?order.currentCycle?.endedDate:null);
  if(!end)return null;
  if(/^\d{4}-\d{2}-\d{2}$/.test(end))return berlinDate(end);
  if(!timestamp(end))return fail('CONTRACT_END','Wirksames Vertragsende ist ungültig.');
  return berlinDate(new Date(Date.parse(end)-1).toISOString());
}
export function memberServicePeriod(order,cycleNumber,correction=null) {
  const duration=order.pricing?.subscription?.cycleDuration;
  if(!((duration?.unit==='WEEK'&&duration.count===4)||(duration?.unit==='DAY'&&duration.count===28)))
    return fail('PAYMENT_FREQUENCY','Automatik benötigt einen bestätigten vierwöchentlichen MEMBER-Vertrag.');
  if(!Number.isInteger(cycleNumber)||cycleNumber<1||cycleNumber>10000)return fail('PAYMENT_CYCLE','Abrechnungszyklus ist nicht eindeutig.');
  if(order.freeTrialDays || order.pricing?.freeTrialDays)return fail('PAYMENT_TRIAL','Verträge mit Probezeit benötigen einen explizit geprüften Leistungsanker.');
  if(correction)return {start:berlinDate(correction.start),end:berlinDate(correction.end),source:'admin-service-period'};
  if(order.pausePeriods?.length&&cycleNumber>1)return fail('PAYMENT_PAUSE','Leistungszeitraum nach einer Vertragspause muss anhand der tatsächlichen Season ausdrücklich bestätigt werden.');
  const start=addCalendarDays(berlinDate(order.startDate),(cycleNumber-1)*28);
  return {start,end:addCalendarDays(start,27),source:'four-week-service-anchor',cycle_number:cycleNumber};
}
export function freeMemberEvidence(order,cycleNumber,period){
  if(order.type!=='ONLINE'||!['ACTIVE','PENDING'].includes(order.status)||!['NOT_APPLICABLE','PAID','PENDING'].includes(order.lastPaymentStatus)||order.freeTrialDays)return null;
  const prices=order.pricing?.prices;
  if(!Array.isArray(prices))return null;
  const matches=prices.filter(span=>Number.isInteger(span.duration?.cycleFrom)&&span.duration.cycleFrom<=cycleNumber
    && (span.duration.numberOfCycles===undefined || (Number.isInteger(span.duration.numberOfCycles)&&span.duration.numberOfCycles>0&&cycleNumber<span.duration.cycleFrom+span.duration.numberOfCycles)));
  if(matches.length!==1)return null;
  const span=matches[0],price=span.price;
  const money=value=>typeof value==='string'&&/^\d+(?:\.\d{1,2})?$/.test(value)?Number(value):null;
  if(price?.currency!=='EUR'||money(price.total)!==0)return null;
  const subtotal=money(price.subtotal),discount=money(price.discount),original=money(order.planPrice);
  if(!((subtotal>0&&discount>=subtotal)||(original===0&&subtotal===0)))return null;
  return {verified:true,source:'wix_order_free',order_id:order.id,period_start:period.start,cycle_number:cycleNumber,status:'free',amount:0,
    reference:`free-order:${order.id}:cycle:${cycleNumber}`,span};
}
export function reconcileMemberPayments(order,events,{cycleNumber,period}={}) {
  if(!Number.isInteger(cycleNumber))return {status:'pending',amount:null,message:'Zyklus noch nicht bekannt.'};
  const candidates=events.filter(e=>e.order_id===order.id && e.cycle_number===cycleNumber);
  const latest=new Map();
  for(const event of candidates) {
    const previous=latest.get(event.transaction_id);
    if(!previous||Date.parse(event.event_time)>Date.parse(previous.event_time)
      || (event.event_time===previous.event_time && ['refunded','review'].includes(event.status)))latest.set(event.transaction_id,event);
  }
  const rows=[...latest.values()];
  const base={verified:true,source:'wix_cashier',order_id:order.id,period_start:period.start,cycle_number:cycleNumber};
  if(rows.some(e=>e.status==='review'||e.currency!=='EUR'))return {...base,status:'review',amount:null,message:'Zahlungs- oder Erstattungsdaten benötigen Prüfung.'};
  const approved=rows.filter(e=>e.status==='paid');
  if(approved.length>1)return {...base,status:'review',amount:null,message:'Mehrere erfolgreiche Transaktionen für denselben Zyklus; mögliche Doppelzahlung prüfen.'};
  if(approved.length===1){const e=approved[0];return {verified:true,source:'wix_cashier',event_id:e.event_id,order_id:order.id,period_start:period.start,cycle_number:cycleNumber,
    status:e.amount===0?'free':'paid',amount:e.amount,reference:e.transaction_id,event_time:e.event_time};}
  if(rows.some(e=>e.status==='refunded'))return {...base,status:'refunded',amount:null,message:'Zahlung wurde erstattet.'};
  return {...base,status:rows.some(e=>e.status==='failed')?'failed':'pending',amount:null,message:'Noch kein erfolgreicher Zahlungsnachweis für diesen Zyklus.'};
}
