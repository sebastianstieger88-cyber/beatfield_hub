import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {generateKeyPair,exportSPKI,SignJWT} from 'jose';
import {receiveOnlyPayment,captureTarget} from '../lib/receive-only-payment.js';
import {createPaymentWebhookHandler} from '../api/wix-payment-webhook.js';
test('capture verifies exact purchase and signature, minimizes data and fails closed',async()=>{
 const keys=await generateKeyPair('RS256'),publicKey=await exportSPKI(keys.publicKey);
 const event={id:'11111111-1111-4111-8111-111111111111',eventTime:'2026-12-26T21:48:50Z',wixAppId:'1380b703-ce81-ff05-f115-39571d94dfcd',eventType:'TRANSACTION_STATUS_CHANGED',transactionStatusChangedEvent:{order:{id:captureTarget.cashierOrderId,wixAppOrderId:captureTarget.orderId,billingAddress:{private:'address'}},transaction:{id:captureTarget.transactionId,status:'APPROVED',amount:{amount:49,currency:'EUR'},contact:{private:'email'}}}};
 const sign=(e,instance=captureTarget.instanceId)=>new SignJWT({data:JSON.stringify({instanceId:instance,eventType:'com.wix.payment.api.pay.v3.PaymentEvent',data:JSON.stringify(e)})}).setProtectedHeader({alg:'RS256'}).sign(keys.privateKey);
 const rows=[],options={publicKey,now:Date.parse('2026-12-27T11:00:00Z'),persist:async row=>{rows.push(row);return {status:'captured-isolated'};}};
 assert.equal((await receiveOnlyPayment(await sign(event),options)).status,'captured-isolated');
 assert.equal(Object.keys(rows[0]).length,11);assert.ok(!JSON.stringify(rows).includes('private'));
 await assert.rejects(receiveOnlyPayment('unsigned',options),e=>e.status===401);
 await assert.rejects(receiveOnlyPayment(await sign(event,'other'),options),e=>e.status===401);
 const other=structuredClone(event);other.transactionStatusChangedEvent.order.wixAppOrderId='22222222-2222-4222-8222-222222222222';
 await assert.rejects(receiveOnlyPayment(await sign(other),options),e=>e.status===503);
 await assert.rejects(receiveOnlyPayment(await sign(event),{...options,now:Date.parse('2026-12-31T00:00:00Z')}),e=>e.status===503);
 await assert.rejects(receiveOnlyPayment(await sign(event),{...options,persist:async()=>{throw new Error('storage unavailable');}}),/storage/);
 assert.equal(rows.length,1);
 assert.doesNotMatch(readFileSync(new URL('../lib/receive-only-payment.js',import.meta.url),'utf8'),/reconcilePending|waitUntil|resolveEcommerce|wix_receive_member_payment/);
});

test('HTTP handler retains capture-only behavior even with stale enabled host flags',async()=>{
 let captures=0,automatic=0;
 const handler=createPaymentWebhookHandler({getEnv:()=>({WIX_MEMBER_PAYMENTS_ENABLED:'true',WIX_PERMANENT_PLANS_ENABLED:'true'}),
  capture:async(raw,{env})=>{captures++;assert.equal(raw,'signed');assert.equal(env.WIX_MEMBER_PAYMENTS_ENABLED,'false');return {status:'captured-isolated'};},
  receive:async()=>{automatic++;},run:async()=>{automatic++;},schedule:()=>{automatic++;}});
 const req={method:'POST',async *[Symbol.asyncIterator](){yield Buffer.from('signed');}};
 const res={setHeader(){},status(s){this.code=s;return this;},json(v){this.body=v;}};
 await handler(req,res);assert.equal(res.code,200);assert.equal(res.body.status,'captured-isolated');assert.equal(captures,1);assert.equal(automatic,0);
});
test('journal persists once, rejects conflicts, hides data and RPC from frontend roles',async()=>{
 const db=await PGlite.create();
 try{
  await db.exec('create role anon; create role authenticated; create role service_role;');
  // Freeze only this isolated historical receiver fixture, never the deployed deadline.
  const captureSql=readFileSync(new URL('../supabase/migrations/20261227110000_isolated_payment_capture.sql',import.meta.url),'utf8');
  await db.exec(captureSql.replaceAll('now()', "'2026-12-27T11:00:00Z'::timestamptz"));
  const row={site_id:captureTarget.siteId,instance_id:captureTarget.instanceId,event_id:'11111111-1111-4111-8111-111111111111',event_time:'2026-12-26T21:48:50Z',event_type:'TRANSACTION_STATUS_CHANGED',ecommerce_order_id:captureTarget.orderId,cashier_order_id:captureTarget.cashierOrderId,transaction_id:captureTarget.transactionId,status:'APPROVED',amount:49,currency:'EUR'};
  const put=async r=>(await db.query('select public.wix_capture_payment_only($1::jsonb) result',[JSON.stringify(r)])).rows[0].result;
  await db.exec('set role service_role');
  assert.equal((await put(row)).status,'captured-isolated');assert.equal((await put(row)).status,'duplicate');
  await assert.rejects(put({...row,amount:50}),/Conflicting/);await assert.rejects(put({...row,contact:'private'}),/Invalid/);
  await assert.rejects(db.query('select * from wix_payment_capture.events'),/permission denied/);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from wix_payment_capture.events')).rows[0].n,1);
  for(const role of ['anon','authenticated']){await db.exec(`set role ${role}`);await assert.rejects(put(row),/permission denied/);await assert.rejects(db.query('select * from wix_payment_capture.events'),/permission denied/);await db.exec('reset role');}
 }finally{await db.close();}
});
