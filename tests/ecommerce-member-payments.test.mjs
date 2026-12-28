import test from 'node:test';
import assert from 'node:assert/strict';
import {ecommerceMemberPayment,resolveEcommerceMemberPayment} from '../lib/ecommerce-member-payments.js';
import {PRICING_PLANS_APP,ECOMMERCE_PAYMENTS_APP,PAYMENT_EVENT,verifyPaymentWebhook} from '../lib/wix-member-payments.js';
import {generateKeyPair,exportSPKI,SignJWT} from 'jose';
const id=n=>`81000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const fixture=()=>({siteId:id(1),order:{id:id(2),planId:id(3),onEcom:true,type:'ONLINE',status:'PENDING',subscriptionId:id(4),startDate:'2027-01-01T23:00:00Z',formData:{submissionId:id(5)},pricing:{subscription:{cycleDuration:{unit:'WEEK',count:4}}}},
 ecommerce:{id:id(6),status:'APPROVED',paymentStatus:'PAID',currency:'EUR',priceSummary:{total:{amount:'49.00'}},lineItems:[{quantity:1,catalogReference:{appId:PRICING_PLANS_APP,catalogItemId:id(3),options:{type:'PLAN',planOptions:{submissionId:id(5)}}},subscriptionInfo:{id:id(7),cycleNumber:1}}]},
 contract:{id:id(7),billingSubscriptionId:id(4),status:'PENDING',subscriptionSettings:{frequency:'WEEK',interval:4,autoRenewal:true,startDate:'2027-01-01T23:00:00Z'}},
 transactions:{orderId:id(6),refunds:[],payments:[{id:id(8),amount:{amount:'49.00'},updatedDate:'2026-12-26T21:48:52Z',regularPaymentDetails:{status:'APPROVED',gatewayTransactionId:id(9),paymentOrderId:id(10),chargebacks:[]}}]}});

test('signed negative updates require exact API corroboration and never become paid evidence',()=>{
 for(const [status,apiStatus] of [['pending','PENDING'],['failed','DECLINED'],['refunded','REFUNDED'],['review','PARTIALLY_REFUNDED']]){
  const f=fixture();f.notice={ecommerce_order_id:id(6),cashier_order_id:id(10),transaction_id:id(9),event_id:id(11),event_time:'2026-12-27T18:00:00Z',amount:49,currency:'EUR',status};
  f.transactions.payments[0].regularPaymentDetails.status=apiStatus;
  assert.equal(ecommerceMemberPayment(f).status,status);
  f.notice.transaction_id=id(99);assert.throws(()=>ecommerceMemberPayment(f));
 }
 const f=fixture();f.notice={ecommerce_order_id:id(6),cashier_order_id:id(10),transaction_id:id(9),event_id:id(11),event_time:'2026-12-27T18:00:00Z',amount:49,currency:'EUR',status:'refunded'};
 assert.throws(()=>ecommerceMemberPayment(f)); // API still APPROVED: no fabricated refund.
 f.notice.status='paid';f.transactions.refunds.push({id:id(90)});assert.equal(ecommerceMemberPayment(f).status,'review');
});
test('authenticated paid eCommerce order binds by contract, plan, submission and cycle despite future PENDING contract',()=>{
 const p=ecommerceMemberPayment(fixture());assert.equal(p.order_id,id(2));assert.equal(p.cycle_number,1);assert.equal(p.amount,49);assert.equal(p.status,'paid');assert.match(p.message,/kein signierter/);
});

test('eCommerce renewal uses its own cycle and discounted transaction without reusing the initial submission',()=>{
 const f=fixture();f.order.status='ACTIVE';f.contract.status='ACTIVE';
 f.ecommerce.id=id(30);f.transactions.orderId=id(30);f.ecommerce.lineItems[0].subscriptionInfo.cycleNumber=2;
 delete f.ecommerce.lineItems[0].catalogReference.options.planOptions;
 f.ecommerce.priceSummary.total.amount='39.20';f.transactions.payments[0].id=id(31);f.transactions.payments[0].amount.amount='39.20';
 f.transactions.payments[0].updatedDate='2027-01-30T12:00:00Z';f.transactions.payments[0].regularPaymentDetails.gatewayTransactionId=id(32);
 const p=ecommerceMemberPayment(f);assert.equal(p.cycle_number,2);assert.equal(p.amount,39.2);assert.equal(p.order_id,f.order.id);assert.equal(p.transaction_id,id(32));
 f.ecommerce.lineItems[0].subscriptionInfo.cycleNumber=undefined;assert.throws(()=>ecommerceMemberPayment(f),e=>e.code==='ECOM_PAYMENT_REVIEW');
});

test('eCommerce renewal ambiguity, paused and ended contracts require review',()=>{
 for(const change of [f=>f.order.status='PAUSED',f=>f.order.status='ENDED',f=>f.order.pausePeriods=[{status:'ACTIVE'}],f=>f.contract.billingSubscriptionId=id(40)]){
  const f=fixture();f.ecommerce.lineItems[0].subscriptionInfo.cycleNumber=2;change(f);
  assert.throws(()=>ecommerceMemberPayment(f),e=>e.code==='ECOM_PAYMENT_REVIEW');
 }
});
test('unrelated contract, plan, submission, ambiguous cart, missing cycle, refunds and amount mismatches cannot grant access',()=>{
 const changes=[f=>f.contract.billingSubscriptionId=id(20),f=>f.order.planId=id(20),f=>f.order.formData.submissionId=id(20),f=>f.ecommerce.lineItems.push(f.ecommerce.lineItems[0]),f=>delete f.ecommerce.lineItems[0].subscriptionInfo.cycleNumber,f=>f.transactions.refunds.push({id:id(20)}),f=>f.transactions.payments[0].amount.amount='39.00',f=>f.transactions.payments[0].regularPaymentDetails.status='AUTHORIZED',f=>f.contract.subscriptionSettings.startDate='2027-01-04T00:00:00Z',f=>f.ecommerce.paymentStatus='NOT_PAID',f=>f.transactions.payments[0].regularPaymentDetails.chargebacks.push({})];
 for(const change of changes){const f=fixture();change(f);assert.throws(()=>ecommerceMemberPayment(f),e=>e.code==='ECOM_PAYMENT_REVIEW');}
});
test('signed notice must match exact gateway transaction and cashier order; amount alone is insufficient',()=>{
 const f=fixture();f.notice={ecommerce_order_id:id(6),cashier_order_id:id(10),transaction_id:id(9),event_id:id(11),event_time:'2026-12-26T21:48:52Z',amount:49,currency:'EUR',status:'paid'};
 assert.equal(ecommerceMemberPayment(f).event_id,id(11));f.notice.transaction_id=id(20);assert.throws(()=>ecommerceMemberPayment(f));
});
test('recovery resolver makes only authenticated GET reads and never creates a purchase or payment',async()=>{
 const f=fixture(),calls=[];
 const fetcher=async(url,options)=>{
  assert.equal(options.method,'GET');calls.push(url);
  const path=new URL(url).pathname;
  const response=path===`/ecom/v1/orders/${id(6)}`?{order:f.ecommerce}:path===`/ecom/v1/payments/orders/${id(6)}`?{orderTransactions:f.transactions}:path===`/ecom/subscription-contracts/v1/subscription-contracts/${id(7)}`?{subscriptionContract:f.contract}:path===`/pricing-plans/v2/orders/${id(2)}`?{order:f.order}:null;
  assert.ok(response);return new Response(JSON.stringify(response));
 };
 const p=await resolveEcommerceMemberPayment({WIX_SITE_ID:id(1),WIX_API_KEY:'synthetic'},{ecommerceOrderId:id(6),pricingOrderId:id(2)},{fetcher});assert.equal(p.status,'paid');assert.equal(calls.length,4);
});
test('signed eCommerce notice still requires authoritative resolution and rejects a different app installation',async()=>{
 const keys=await generateKeyPair('RS256');
 const env={WIX_SITE_ID:id(1),WIX_WEBHOOK_INSTANCE_ID:'isolated-instance',WIX_PAYMENTS_PUBLIC_KEY:await exportSPKI(keys.publicKey)};
 const event={id:id(11),eventTime:'2026-12-26T21:48:52Z',wixAppId:ECOMMERCE_PAYMENTS_APP,eventType:'TRANSACTION_UPDATED',transactionUpdatedEvent:{order:{id:id(10),wixAppOrderId:id(6)},transaction:{id:id(9),status:'APPROVED',amount:{amount:49,currency:'EUR'}}}};
 const token=await new SignJWT({data:{instanceId:env.WIX_WEBHOOK_INSTANCE_ID,eventType:PAYMENT_EVENT,data:JSON.stringify(event)}}).setProtectedHeader({alg:'RS256'}).setIssuedAt().setExpirationTime('5m').sign(keys.privateKey);
 const notice=await verifyPaymentWebhook(token,env);assert.equal(notice.requiresEcommerceResolution,true);assert.equal(notice.order_id,undefined);
 const f=fixture();f.notice=notice;assert.equal(ecommerceMemberPayment(f).order_id,id(2));
 await assert.rejects(verifyPaymentWebhook(token,{...env,WIX_WEBHOOK_INSTANCE_ID:'other-instance'}),/Installation/);
});

test('automatic resolver respects Wix maximum 50 and finds contract beyond the first page',async()=>{
 const f=fixture(),offsets=[];
 const fetcher=async(url,options)=>{
  assert.equal(options.method,'GET');const u=new URL(url),path=u.pathname;let response;
  if(path==='/ecom/v1/orders/'+id(6))response={order:f.ecommerce};
  else if(path==='/ecom/v1/payments/orders/'+id(6))response={orderTransactions:f.transactions};
  else if(path==='/ecom/subscription-contracts/v1/subscription-contracts/'+id(7))response={subscriptionContract:f.contract};
  else if(path==='/pricing-plans/v2/orders/'+id(2))response={order:f.order};
  else if(path==='/pricing-plans/v2/orders'){
   assert.equal(u.searchParams.get('limit'),'50');assert.equal(u.searchParams.get('planIds'),id(3));
   const offset=Number(u.searchParams.get('offset'));offsets.push(offset);
   response={orders:offset===0?Array.from({length:50},(_,i)=>({...f.order,id:id(100+i),subscriptionId:id(900)})):[f.order]};
  }else throw Error('Unexpected request');
  return new Response(JSON.stringify(response));
 };
 const payment=await resolveEcommerceMemberPayment({WIX_SITE_ID:id(1),WIX_API_KEY:'synthetic'},{ecommerceOrderId:id(6)},{fetcher});
 assert.equal(payment.status,'paid');assert.equal(payment.order_id,id(2));assert.deepEqual(offsets,[0,50]);
});
