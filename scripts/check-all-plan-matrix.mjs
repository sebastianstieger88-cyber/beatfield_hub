import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
import {applyReleasePolicy} from '../lib/release-policy.js';
import {processPermanentOrder} from '../lib/permanent-wix-server.js';
import {resolveEcommerceMemberPayment} from '../lib/ecommerce-member-payments.js';
import {reconcilePendingMemberPayments} from '../lib/member-payment-worker.js';
import {reconcileImportJobs} from '../lib/wix-import-worker.js';
import {bookingAccessForDate} from '../lib/booking-access.js';
import {PRICING_PLANS_APP} from '../lib/wix-member-payments.js';
const ctx=JSON.parse(readFileSync('tests/fixtures/permanent-plan-release-config.json','utf8'));
const site=ctx.rules[0].site_id,loc=ctx.rules[0].location_id;
const env=applyReleasePolicy({WIX_SITE_ID:site,WIX_API_KEY:'synthetic',SUPABASE_URL:'https://synthetic.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic'});
const db=await PGlite.create();const results=[];let serial=1000,order,ec,contract,transactions,fullName;
const id=()=>`92000000-0000-4000-8000-${String(serial++).padStart(12,'0')}`;
const rpcTypes={wix_receive_member_payment:{payment:'jsonb'},wix_claim_member_payments:{batch_size:'integer',source_site:'uuid'},wix_finish_member_payment:{receipt_id:'uuid',lease_token:'uuid',result_status:'text',result_message:'text'},wix_confirm_member_payment:{proof:'jsonb'},wix_confirm_free_member_period:{proof:'jsonb'},wix_update_membership_access:{snapshot:'jsonb'},wix_apply_permanent_plan:{incoming:'jsonb'},wix_queue_import:{site:'uuid',import_kind:'text',external:'uuid'},wix_claim_import_jobs:{batch_size:'integer',source_site:'uuid'},wix_finish_import_job:{job:'jsonb',result_status:'text',result_message:'text'}};
async function rpc(name,body){const types=rpcTypes[name];assert.ok(types,name);const args=Object.entries(body);const q=args.map(([k],i)=>`"${k}" => $${i+1}::${types[k]}`).join(',');const values=args.map(([k,v])=>types[k]==='jsonb'?JSON.stringify(v):v);const set=['wix_claim_member_payments','wix_claim_import_jobs'].includes(name);const rows=(await db.query(set?`select * from public.${name}(${q})`:`select public.${name}(${q}) result`,values)).rows;return set?rows:rows[0].result;}
const rows=async name=>(await db.query(`select row_to_json(t) result from public.${name} t`)).rows.map(r=>r.result);
async function fetcher(url,options={}){
 const u=new URL(url),p=u.pathname;let result;
 if(u.hostname==='www.wixapis.com'){
  assert.equal(options.method,'GET','No Wix mutation allowed');
  if(p==='/pricing-plans/v2/orders') {assert.ok(Number(u.searchParams.get('limit'))<=50);result={orders:[order]};}
  else if(p===`/pricing-plans/v2/orders/${order.id}`)result={order};
  else if(p.startsWith('/contacts/'))result={contact:{info:{name:{first:fullName,last:''}},primaryInfo:{phone:''}}};
  else if(p===`/ecom/v1/orders/${ec?.id}`)result={order:ec};
  else if(p===`/ecom/v1/payments/orders/${ec?.id}`)result={orderTransactions:transactions};
  else if(p===`/ecom/subscription-contracts/v1/subscription-contracts/${contract?.id}`)result={subscriptionContract:contract};
  else throw Error('Unexpected mocked Wix path '+p);
 }else if(u.hostname==='synthetic.invalid'){
  const resource=p.replace('/rest/v1/','');
  if(resource.startsWith('rpc/'))result=await rpc(resource.slice(4),JSON.parse(options.body));
  else {assert.match(resource,/^[a-z_]+$/);const filters=[],values=[];for(const [k,v]of u.searchParams){if(['select','order'].includes(k))continue;assert.ok(v.startsWith('eq.'),v);values.push(v.slice(3));filters.push(`"${k}"=$${values.length}`);}result=(await db.query(`select row_to_json(t) result from (select * from public.${resource}${filters.length?' where '+filters.join(' and '):''}) t`,values)).rows.map(r=>r.result);}
 }else throw Error('External network prohibited');
 return new Response(JSON.stringify(result),{status:200,headers:{'Content-Type':'application/json'}});
}
function fixture(rule,days,amount){fullName='Isolated '+serial;const buyer=id();order={id:id(),planId:rule.offer_id,onEcom:rule.model==='MEMBER',type:'ONLINE',status:'PENDING',lastPaymentStatus:'PENDING',startDate:'2027-01-01T23:00:00Z',updatedDate:'2026-12-28T15:00:00Z',buyer:{memberId:buyer,contactId:buyer},formData:{formId:rule.form_id,submissionId:id(),submissionData:{[rule.field_key]:days.join(' & ')}},pricing:rule.model==='MEMBER'?{subscription:{cycleDuration:{unit:'WEEK',count:4}}}:{prices:[{price:{subtotal:String(rule.price),discount:String(rule.price-amount),total:String(amount),currency:'EUR'}}]},currentCycle:{index:1}};
 if(rule.model==='FLEX')order.endDate='2027-01-29T22:59:59Z';else order.subscriptionId=id();
}
async function paidMember(rule,amount,cycle){
 ec={id:id(),status:'APPROVED',paymentStatus:'PAID',currency:'EUR',priceSummary:{total:{amount:String(amount)}},lineItems:[{quantity:1,catalogReference:{appId:PRICING_PLANS_APP,catalogItemId:rule.offer_id,options:{type:'PLAN',planOptions:{submissionId:order.formData.submissionId}}},subscriptionInfo:{id:id(),cycleNumber:cycle}}]};
 contract={id:ec.lineItems[0].subscriptionInfo.id,billingSubscriptionId:order.subscriptionId,status:'PENDING',subscriptionSettings:{frequency:'WEEK',interval:4,autoRenewal:true,startDate:order.startDate}};
 transactions={orderId:ec.id,refunds:[],payments:[{id:id(),amount:{amount:String(amount)},updatedDate:cycle===1?'2026-12-28T16:00:00Z':'2027-01-30T12:00:00Z',regularPaymentDetails:{status:'APPROVED',gatewayTransactionId:id(),paymentOrderId:id(),chargebacks:[]}}]};
 const payment=await resolveEcommerceMemberPayment(env,{ecommerceOrderId:ec.id},{fetcher});await rpc('wix_receive_member_payment',{payment});
 const worked=await reconcilePendingMemberPayments(env,{fetcher});assert.equal(worked.outcomes[0]?.status,'processed',JSON.stringify(worked));
}
async function checkCourseLists(rule,days,season){
 const bookings=(await rows('season_bookings')).filter(b=>b.season_id===season.id);assert.equal(bookings.length,1);const b=bookings[0];
 const participants=(await rows('participants')).filter(p=>p.season_id===season.id);assert.equal(participants.length,days.length);assert.equal(new Set(participants.map(p=>p.course_id)).size,days.length);
 const source=readFileSync('app.js','utf8');const selection=source.slice(source.indexOf('function getParticipantsForCourse('),source.indexOf('function getStandaloneEntrySession('));
 let eligibleDates=0;for(const c of ctx.courses){const names=runInNewContext(selection+'\ngetParticipantsForCourse(course,season)',{state:{participants,attendanceSeasonId:season.id},course:c.id,season:season.id});assert.equal(names.length,days.includes(c.weekday)?1:0,c.weekday);for(const a of(await rows('attendance_sessions')).filter(a=>a.season_id===season.id&&a.course_id===c.id))if(days.includes(c.weekday)){assert.equal(bookingAccessForDate(b,a.session_date,c.weekday,{blocks:await rows('booking_access_blocks')}),true);eligibleDates++;}}
 assert.equal(eligibleDates,days.length*4);return b;
}
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.test_actor',true),'')::uuid$$;grant usage on schema public,auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;set check_function_bodies=off;`);
 const schema=JSON.parse(readFileSync('.local-tools/production-schema.json','utf8'));let reset=false;await db.exec(schema.map(item=>{const first=item.ord>=30&&!reset;if(first)reset=true;return(first?'revoke all on all functions in schema public from public;\n':'')+item.ddl+';';}).join('\n'));
 for(const name of readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort())await db.exec(readFileSync('supabase/migrations/'+name,'utf8'));
 await db.query("insert into public.training_locations(id,name,capacity) values($1,'Brüggen isolated',12)",[loc]);
 for(const c of ctx.courses)await db.query('insert into public.courses(id,name,weekday,time,location_id) values($1,$2,$3,$4,$5)',[c.id,c.name,c.weekday,c.time,loc]);
 for(const s of ctx.seasons){await db.query('insert into public.seasons(id,name,start_date,end_date,status) values($1,$2,$3,$4,$5)',[s.id,s.name,s.start_date,s.end_date,s.status]);await db.query('insert into public.season_locations values($1,$2)',[s.id,loc]);await db.query(`insert into public.attendance_sessions(course_id,season_id,session_date) select c.id,$1,d::date from generate_series($2::date,$3::date,interval '1 day') d join public.courses c on c.weekday=case extract(isodow from d) when 1 then 'Montag' when 3 then 'Mittwoch' when 6 then 'Samstag' end`,[s.id,s.start_date,s.end_date]);}
 for(const r of ctx.rules)await db.query('insert into public.wix_plan_rules(id,site_id,offer_id,label,location_id,package_type,model,valid_from,day_source,form_id,field_key,fixed_days,active,verified_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,$13)',[r.id,r.site_id,r.offer_id,r.label,loc,r.package_type,r.model,r.valid_from,r.day_source,r.form_id,r.field_key,r.fixed_days,r.verified_at]);
 const jan=ctx.seasons.find(s=>s.start_date==='2027-01-02'),feb=ctx.seasons.find(s=>s.start_date==='2027-01-30');
 for(const rule of ctx.rules){const dayCount=Number(rule.package_type[0]);const combos=dayCount===1?[['Montag'],['Mittwoch'],['Samstag']]:dayCount===2?[['Montag','Mittwoch'],['Montag','Samstag'],['Mittwoch','Samstag']]:[['Montag','Mittwoch','Samstag']];
  for(const days of combos)for(const factor of (rule.model==='FLEX'?[1,0.8,0]:[1,0.8])){
   await db.exec('begin');const amount=Math.round(rule.price*factor*100)/100;fixture(rule,days,amount);
   const pending=await processPermanentOrder(env,order.id,{preview:false,fetcher});assert.equal(pending.status,'payment_pending',JSON.stringify(pending));assert.equal((await rows('season_bookings')).length,0);
   if(rule.model==='MEMBER')await paidMember(rule,amount,1);else{order.lastPaymentStatus=amount===0?'NOT_APPLICABLE':'PAID';await rpc('wix_queue_import',{site,import_kind:'plan',external:order.id});const worked=await reconcileImportJobs(env,{fetcher});assert.equal(worked.outcomes[0]?.status,'processed',JSON.stringify(worked));}
   const b=await checkCourseLists(rule,days,jan);assert.equal(Number(b.paid_amount),amount);const bid=b.id;
   await processPermanentOrder(env,order.id,{preview:false,fetcher});assert.equal((await checkCourseLists(rule,days,jan)).id,bid);
   assert.equal((await rows('wix_memberships')).length,rule.model==='MEMBER'?1:0);
   if(rule.model==='MEMBER'){
    order.currentCycle.index=2;order.updatedDate='2027-01-30T12:01:00Z';
    const unpaid=await processPermanentOrder(env,order.id,{preview:false,cycleNumber:2,fetcher});assert.equal(unpaid.status,'payment_pending');assert.equal((await rows('season_bookings')).filter(b=>b.season_id===feb.id).length,0);
    await paidMember(rule,amount,2);const next=await checkCourseLists(rule,days,feb);assert.equal(Number(next.paid_amount),amount);await processPermanentOrder(env,order.id,{preview:false,cycleNumber:2,fetcher});assert.equal((await checkCourseLists(rule,days,feb)).id,next.id);
   }else{await processPermanentOrder(env,order.id,{preview:false,cycleNumber:2,fetcher});assert.equal((await rows('season_bookings')).filter(b=>b.season_id===feb.id).length,0);}
   results.push({plan:rule.label,days,amount,dates:days.length*4,duplicateSafe:true,renewalVerified:rule.model==='MEMBER',flexNeverAutoRenews:rule.model==='FLEX'});await db.exec('rollback');
  }
 }
 const report={checkedAt:new Date().toISOString(),scope:'isolated exported production schema, actual six mappings, synthetic orders and mocked read-only Wix APIs; no network',passed:results.length,results,productionWrites:false,wixMutations:false,purchasesCreated:0,chargesCreated:0};writeFileSync('docs/test-results/all-plan-isolated-matrix.json',JSON.stringify(report,null,2));console.log(JSON.stringify({passed:results.length,allSixPlans:true,allDayCombinations:true,discounts:true,duplicateSafe:true,unpaidDoesNotEnroll:true,memberRenewal:true,flexNoRenewal:true}));
}finally{await db.close();}
