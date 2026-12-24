import test from 'node:test';
import assert from 'node:assert/strict';
import {processPermanentOrder} from '../lib/permanent-wix-server.js';
import {importWix} from '../lib/wix-server.js';
const id='11111111-1111-4111-8111-111111111111',offer='22222222-2222-4222-8222-222222222222',buyer='33333333-3333-4333-8333-333333333333';
const env={WIX_SITE_ID:'44444444-4444-4444-8444-444444444444',WIX_API_KEY:'synthetic',SUPABASE_URL:'https://synthetic.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic'};
function fixture() {
  const requests=[];
  const order={id,planId:offer,startDate:'2027-01-04T00:00:00+01:00',endDate:'2027-01-31T23:59:59+01:00',updatedDate:'2026-12-01T10:00:00Z',buyer:{contactId:buyer,memberId:buyer},status:'ACTIVE',lastPaymentStatus:'PAID',pricing:{prices:[{price:{total:'49'}}]},formData:{formId:buyer,submissionId:id}};
  const rule={id:'r',site_id:env.WIX_SITE_ID,offer_id:offer,location_id:'loc',package_type:'1x TRAIN',model:'FLEX',valid_from:'2027-01-04',active:true,day_source:'form',form_id:buyer,field_key:'training_days',verified_at:'2026-12-01T00:00:00Z'};
  const tables={wix_booking_links:[],wix_plan_rules:[rule],training_locations:[{id:'loc',name:'Synthetic Location',capacity:12}],courses:[{id:'course',location_id:'loc',weekday:'Mittwoch'}],seasons:[{id:'jan',name:'Synthetic January',start_date:'2027-01-04',end_date:'2027-01-31',status:'planned'}],season_locations:[{season_id:'jan',location_id:'loc'}],wix_period_corrections:[],wix_payment_evidence:[],wix_memberships:[]};
  const fetcher=async(url,options={})=>{requests.push({url,method:options.method??'GET',body:options.body});let value;
    const path=new URL(url).pathname;
    if(path.startsWith('/pricing-plans/v2/orders/'))value={order};
    else if(path.startsWith('/contacts/'))value={contact:{info:{name:{first:'Synthetic',last:'Buyer'}}}};
    else if(path.startsWith('/form-submission-service/'))value={submission:{id,formId:buyer,submitter:{memberId:buyer},submissions:{training_days:'Mittwoch | 18:00 Uhr'}}};
    else if(path==='/rest/v1/rpc/wix_apply_import')value={status:'imported'};
    else if(path==='/rest/v1/rpc/wix_apply_permanent_plan')value={status:'imported'};
    else if(path==='/rest/v1/rpc/wix_update_membership_access'||path==='/rest/v1/rpc/wix_confirm_member_payment'||path==='/rest/v1/rpc/wix_confirm_free_member_period')value={status:'saved'};
    else value=tables[path.split('/').at(-1)];
    assert.notEqual(value,undefined,`unexpected request: ${path}`);return new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
  };return {order,rule,tables,requests,fetcher};
}
test('authoritative preview fetches referenced form and writes nothing',async()=>{const f=fixture();const result=await processPermanentOrder(env,id,{fetcher:f.fetcher});assert.equal(result.preview,true);assert.equal(result.status,'confirmed');assert.deepEqual(result.days,['Mittwoch']);assert.ok(f.requests.every(r=>r.method==='GET'));assert.ok(f.requests.some(r=>r.url.includes('fieldSet=FULL')));});

function memberFixture(){const f=fixture();delete f.order.endDate;f.rule.model='MEMBER';f.order.type='ONLINE';f.order.currentCycle={index:2,startedDate:'2027-01-31T12:00:00Z'};f.order.pricing.subscription={cycleDuration:{unit:'WEEK',count:4}};
  f.tables.seasons=[{id:'feb',name:'Synthetic February',start_date:'2027-02-01',end_date:'2027-02-28',status:'planned'}];f.tables.season_locations=[{season_id:'feb',location_id:'loc'}];
  f.tables.wix_member_payment_events=[{event_id:buyer,event_time:'2027-01-31T12:00:00Z',order_id:id,transaction_id:'synthetic-transaction',cycle_number:2,status:'paid',amount:39.2,currency:'EUR'}];return f;}
const automaticEnv={...env,WIX_PERMANENT_PLANS_ENABLED:'true',WIX_MEMBER_PAYMENTS_ENABLED:'true'};
test('automatic server verifies discounted cycle evidence before atomic February enrollment',async()=>{const f=memberFixture();await processPermanentOrder(automaticEnv,id,{preview:false,fetcher:f.fetcher});
  const proof=f.requests.findIndex(r=>r.url.endsWith('/rpc/wix_confirm_member_payment')),write=f.requests.findIndex(r=>r.url.endsWith('/rpc/wix_apply_permanent_plan'));
  assert.ok(proof>=0&&write>proof);const verified=JSON.parse(f.requests[proof].body).proof;assert.equal(verified.order_id,id);assert.equal(verified.period_start,'2027-02-01');const incoming=JSON.parse(f.requests[write].body).incoming;assert.equal(incoming.period.start,'2027-02-01');assert.equal(incoming.payment.amount,39.2);assert.equal(incoming.status,'confirmed');});
test('order PAID and a previous cycle never unlock a new MEMBER period',async()=>{const f=memberFixture();f.tables.wix_member_payment_events[0].cycle_number=1;const result=await processPermanentOrder(automaticEnv,id,{fetcher:f.fetcher});assert.equal(result.status,'payment_pending');assert.ok(f.requests.every(r=>r.method==='GET'));});
test('automatic server handles an explicit 100 percent coupon without fictitious revenue',async()=>{const f=memberFixture();f.tables.wix_member_payment_events=[];f.order.planPrice='49';f.order.pricing.prices=[{duration:{cycleFrom:2,numberOfCycles:1},price:{subtotal:'49',discount:'49',total:'0',currency:'EUR'}}];
  await processPermanentOrder(automaticEnv,id,{preview:false,fetcher:f.fetcher});assert.ok(f.requests.some(r=>r.url.endsWith('/rpc/wix_confirm_free_member_period')));const incoming=JSON.parse(f.requests.find(r=>r.url.endsWith('/rpc/wix_apply_permanent_plan')).body).incoming;assert.equal(incoming.payment.amount,0);assert.equal(incoming.status,'confirmed');});
test('server cannot commit while release gate is disabled',async()=>{const f=fixture();await assert.rejects(processPermanentOrder(env,id,{preview:false,fetcher:f.fetcher}),/nicht freigegeben/);assert.ok(f.requests.every(r=>r.method==='GET'));});
test('legacy route is unchanged without permanent release flag',async()=>{const f=fixture();await importWix(env,'plan',id,f.fetcher);assert.ok(f.requests.some(r=>r.url.endsWith('/rpc/wix_apply_import')));assert.ok(f.requests.every(r=>!r.url.includes('wix_plan_rules')));});
test('enabled permanent route uses separate atomic RPC and no legacy write',async()=>{const f=fixture();const result=await importWix({...env,WIX_PERMANENT_PLANS_ENABLED:'true'},'plan',id,f.fetcher);assert.equal(result.status,'imported');assert.ok(f.requests.some(r=>r.url.endsWith('/rpc/wix_apply_permanent_plan')));assert.ok(f.requests.every(r=>!r.url.endsWith('/rpc/wix_apply_import')));});
test('referenced submission must match buyer',async()=>{const f=fixture();const wrapped=async(url,options)=>url.includes('/form-submission-service/')?new Response(JSON.stringify({submission:{id,formId:buyer,submitter:{memberId:offer},submissions:{training_days:'Mittwoch'}}}),{status:200}):f.fetcher(url,options);const result=await processPermanentOrder(env,id,{fetcher:wrapped});assert.equal(result.status,'review');assert.equal(result.code,'FORM_CONFLICT');});
test('inactive future rule cannot fall back to a historical legacy mapping',async()=>{const f=fixture();f.rule.active=false;await importWix({...env,WIX_PERMANENT_PLANS_ENABLED:'true'},'plan',id,f.fetcher);assert.ok(f.requests.every(r=>!r.url.endsWith('/rpc/wix_apply_import')));const write=f.requests.find(r=>r.url.endsWith('/rpc/wix_apply_permanent_plan'));assert.equal(JSON.parse(write.body).incoming.code,'RULE_INACTIVE');});
