import test from 'node:test';
import assert from 'node:assert/strict';
import {applyReleasePolicy,memberPlanAllowed,trainMemberSite,trainMemberPlan} from '../lib/release-policy.js';
import {reconcileImportJobs} from '../lib/wix-import-worker.js';
import {resolveEcommerceMemberPayment} from '../lib/ecommerce-member-payments.js';
import {PRICING_PLANS_APP} from '../lib/wix-member-payments.js';
test('controlled release enables only the production TRAIN member plan, keeps FLEX off and supports kill switch',async()=>{
 const env=applyReleasePolicy({WIX_SITE_ID:trainMemberSite});
 assert.equal(env.WIX_MEMBER_PAYMENTS_ENABLED,'true');assert.equal(env.WIX_PERMANENT_PLANS_ENABLED,'true');
 assert.equal(memberPlanAllowed(env,trainMemberPlan),true);
 for(const id of ['b410c0cd-6f64-4850-80f3-967a5e6ed846','674b5b40-e525-41c3-93bd-b769810bbdd5','3dbd8895-e73d-4fe5-a162-a3a2751c00f4',null])assert.equal(memberPlanAllowed(env,id),false);
 assert.equal((await reconcileImportJobs(env,{fetcher:()=>{throw Error('FLEX network forbidden');}})).disabled,true);
 assert.equal(applyReleasePolicy({...env,WIX_TRAIN_MEMBER_DISABLED:'true'}).WIX_MEMBER_PAYMENTS_ENABLED,'false');
 assert.equal(applyReleasePolicy({WIX_SITE_ID:'another-site'}).WIX_MEMBER_PAYMENTS_ENABLED,'false');
});
test('BEAT eCommerce notice stops after read-only order lookup, before journal or enrollment writes',async()=>{
 let calls=0;
 await assert.rejects(resolveEcommerceMemberPayment({WIX_SITE_ID:trainMemberSite,WIX_API_KEY:'synthetic'},{ecommerceOrderId:'bb82bbc4-8265-4eaa-9e6d-64c395eb5f60'},{fetcher:async(url,options)=>{
  calls++;assert.equal(options.method,'GET');return new Response(JSON.stringify({order:{lineItems:[{catalogReference:{appId:PRICING_PLANS_APP,catalogItemId:'b410c0cd-6f64-4850-80f3-967a5e6ed846'}}]}}),{status:200});
 }}),/nicht für die kontrollierte TRAIN-MEMBER/);assert.equal(calls,1);
});
