import test from 'node:test';
import assert from 'node:assert/strict';
import {applyReleasePolicy,memberPlanAllowed,permanentPlanAllowed,releasedMemberPlans,releasedFlexPlans,trainMemberSite,trainMemberPlan} from '../lib/release-policy.js';
import {reconcileImportJobs} from '../lib/wix-import-worker.js';
import {resolveEcommerceMemberPayment} from '../lib/ecommerce-member-payments.js';
import {PRICING_PLANS_APP} from '../lib/wix-member-payments.js';
test('reviewed release admits only six plans, separates MEMBER from FLEX and supports model kill switches',async()=>{
 const env=applyReleasePolicy({WIX_SITE_ID:trainMemberSite});
 assert.equal(env.WIX_MEMBER_PAYMENTS_ENABLED,'true');assert.equal(env.WIX_PERMANENT_PLANS_ENABLED,'true');
 assert.equal(memberPlanAllowed(env,trainMemberPlan),true);
 for(const id of [...releasedFlexPlans,'unknown',null])assert.equal(memberPlanAllowed(env,id),false);
 for(const id of releasedMemberPlans)assert.equal(memberPlanAllowed(env,id),true);
 for(const id of [...releasedMemberPlans,...releasedFlexPlans])assert.equal(permanentPlanAllowed(env,id),true);
 assert.equal(permanentPlanAllowed(env,'unknown'),false);
 assert.equal(env.WIX_FLEX_IMPORTS_ENABLED,'true');
 const flexOff=applyReleasePolicy({...env,WIX_FLEX_IMPORTS_DISABLED:'true'});assert.equal(flexOff.WIX_MEMBER_PAYMENTS_ENABLED,'true');
 const memberOff=applyReleasePolicy({...env,WIX_MEMBER_PAYMENTS_DISABLED:'true'});assert.equal(memberOff.WIX_FLEX_IMPORTS_ENABLED,'true');assert.equal(memberOff.WIX_MEMBER_PAYMENTS_ENABLED,'false');
 assert.equal((await reconcileImportJobs(flexOff,{fetcher:()=>{throw Error('FLEX network forbidden');}})).disabled,true);
 assert.equal(applyReleasePolicy({...env,WIX_TRAIN_MEMBER_DISABLED:'true'}).WIX_MEMBER_PAYMENTS_ENABLED,'false');
 assert.equal(applyReleasePolicy({WIX_SITE_ID:'another-site'}).WIX_MEMBER_PAYMENTS_ENABLED,'false');
});
test('FLEX eCommerce notice stops after read-only order lookup, before journal or enrollment writes',async()=>{
 let calls=0;
 await assert.rejects(resolveEcommerceMemberPayment({WIX_SITE_ID:trainMemberSite,WIX_API_KEY:'synthetic'},{ecommerceOrderId:'bb82bbc4-8265-4eaa-9e6d-64c395eb5f60'},{fetcher:async(url,options)=>{
  calls++;assert.equal(options.method,'GET');return new Response(JSON.stringify({order:{lineItems:[{catalogReference:{appId:PRICING_PLANS_APP,catalogItemId:'217406ff-be39-43b9-af57-1c9dba59e43e'}}]}}),{status:200});
 }}),/nicht für die freigegebene MEMBER/);assert.equal(calls,1);
});
