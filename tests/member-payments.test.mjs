import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,exportSPKI,SignJWT} from 'jose';
import {normalizeCashierEvent,verifyPaymentWebhook,memberServicePeriod,reconcileMemberPayments,freeMemberEvidence,memberEffectiveEnd,PRICING_PLANS_APP,PAYMENT_EVENT} from '../lib/wix-member-payments.js';
const id='11111111-1111-4111-8111-111111111111',oid='22222222-2222-4222-8222-222222222222';
const order={id:oid,startDate:'2027-01-04T00:00:00+01:00',pricing:{subscription:{cycleDuration:{unit:'WEEK',count:4}}},currentCycle:{index:1,startedDate:'2027-01-04T00:00:00+01:00'}};
const event={id,eventTime:'2027-01-31T12:00:00Z',wixAppId:PRICING_PLANS_APP,eventType:'TRANSACTION_STATUS_CHANGED',transactionStatusChangedEvent:{order:{wixAppOrderId:oid},transaction:{id:'synthetic-transaction',status:'APPROVED',amount:{amount:39.2,currency:'EUR'},recurringPaymentDetails:{cycleNumber:2}}}};
const normalize=e=>normalizeCashierEvent(e,'synthetic-site');
test('approved Cashier transaction carries actual coupon-adjusted amount and cycle',()=>{const p=normalize(event);assert.equal(p.status,'paid');assert.equal(p.amount,39.2);assert.equal(p.cycle_number,2);});
test('January 31 charge funds February 1 service, not January season',()=>{assert.equal(memberServicePeriod(order,2).start,'2027-02-01');assert.equal(memberServicePeriod(order,2).end,'2027-02-28');});
test('calendar periods do not drift over Berlin DST',()=>{const o={...order,startDate:'2027-03-01T00:00:00+01:00'};assert.equal(memberServicePeriod(o,2).start,'2027-03-29');assert.equal(memberServicePeriod(o,3).start,'2027-04-26');});
test('wrong recurrence, trial and missing cycle do not fabricate periods',()=>{assert.throws(()=>memberServicePeriod({...order,freeTrialDays:7},1));assert.throws(()=>memberServicePeriod({...order,pricing:{subscription:{cycleDuration:{unit:'MONTH',count:1}}}},2));assert.throws(()=>memberServicePeriod(order,0));});
test('authorization alone is not a successful payment',()=>{const e=structuredClone(event);e.transactionStatusChangedEvent.transaction.status='AUTHORIZED';assert.equal(normalize(e).status,'pending');});
test('sandbox, currency, partial refund and unknown cycle require review',()=>{
  for(const change of [{sandbox:true},{amount:{amount:49,currency:'USD'}},{status:'PARTIALLY_REFUNDED',refundedAmount:{amount:10,currency:'EUR'}},{recurringPaymentDetails:{}}]){const e=structuredClone(event);Object.assign(e.transactionStatusChangedEvent.transaction,change);assert.equal(normalize(e).status,'review');}
});
test('same transaction is counted once, late failure cannot replace later approval',()=>{const good=normalize(event),bad={...good,event_id:'failed',status:'failed',event_time:'2027-01-30T12:00:00Z'};const p=reconcileMemberPayments(order,[good,bad,good],{cycleNumber:2,period:{start:'2027-02-01'}});assert.equal(p.amount,39.2);assert.equal(p.status,'paid');assert.equal(p.period_start,'2027-02-01');});
test('different successful transactions and refund block automatic re-confirmation',()=>{const good=normalize(event);assert.equal(reconcileMemberPayments(order,[good,{...good,transaction_id:'another'}],{cycleNumber:2,period:{start:'2027-02-01'}}).status,'review');assert.equal(reconcileMemberPayments(order,[good,{...good,event_id:'refund',status:'refunded',event_time:'2027-02-02T12:00:00Z'}],{cycleNumber:2,period:{start:'2027-02-01'}}).status,'refunded');});
test('payment for cycle 1 never proves cycle 2',()=>{assert.equal(reconcileMemberPayments(order,[{...normalize(event),cycle_number:1}],{cycleNumber:2,period:{start:'2027-02-01'}}).status,'pending');});

test('100 percent coupon proves only its explicitly priced cycle',()=>{
  const o={...order,type:'ONLINE',status:'ACTIVE',lastPaymentStatus:'NOT_APPLICABLE',planPrice:'49',pricing:{prices:[
    {duration:{cycleFrom:1,numberOfCycles:1},price:{subtotal:'49',discount:'49',total:'0',currency:'EUR'}},
    {duration:{cycleFrom:2},price:{subtotal:'49',discount:'0',total:'49',currency:'EUR'}}]}};
  assert.equal(freeMemberEvidence(o,1,{start:'2027-01-04'}).amount,0);
  assert.equal(freeMemberEvidence(o,2,{start:'2027-02-01'}),null);
  o.pricing.prices[0].price.subtotal='0';o.pricing.prices[0].price.discount='0';
  assert.equal(freeMemberEvidence(o,1,{start:'2027-01-04'}),null);
});
test('ambiguous free pricing spans never grant a period',()=>{
  const span={duration:{cycleFrom:1},price:{subtotal:'49',discount:'49',total:'0',currency:'EUR'}};
  assert.equal(freeMemberEvidence({...order,type:'ONLINE',status:'ACTIVE',lastPaymentStatus:'PAID',pricing:{prices:[span,span]}},2,{start:'2027-02-01'}),null);
});
test('exclusive midnight end retains the final paid Berlin day',()=>{
  assert.equal(memberEffectiveEnd({...order,endDate:'2027-02-01T00:00:00+01:00'}),'2027-01-31');
  assert.equal(memberEffectiveEnd({...order,autoRenewCanceled:true,currentCycle:{endedDate:'2027-02-01T00:00:00+01:00'}}),'2027-01-31');
});
test('JWT signature and app instance are verified before accepting payment claims',async()=>{
  const {publicKey,privateKey}=await generateKeyPair('RS256');
  const env={WIX_PAYMENTS_PUBLIC_KEY:await exportSPKI(publicKey),WIX_WEBHOOK_INSTANCE_ID:'synthetic-instance',WIX_SITE_ID:'synthetic-site'};
  const token=await new SignJWT({data:{instanceId:'synthetic-instance',eventType:PAYMENT_EVENT,data:JSON.stringify(event)}}).setProtectedHeader({alg:'RS256'}).setIssuedAt().setExpirationTime('5m').sign(privateKey);
  assert.equal((await verifyPaymentWebhook(token,env)).amount,39.2);
  await assert.rejects(verifyPaymentWebhook(token,{...env,WIX_WEBHOOK_INSTANCE_ID:'other-instance'}),/Installation/);
  const other=await generateKeyPair('RS256');await assert.rejects(verifyPaymentWebhook(token,{...env,WIX_PAYMENTS_PUBLIC_KEY:await exportSPKI(other.publicKey)}),/verifiziert/);
});
