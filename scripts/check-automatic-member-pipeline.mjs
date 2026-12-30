import {receiveMemberPayment,runMemberPaymentCycle} from '../lib/member-payment-pipeline.js';
import {runMemberRetryJob} from '../lib/member-retry-job.js';
import {applyReleasePolicy} from '../lib/release-policy.js';
import {manualMemberReconcile} from '../lib/member-review.js';
// Isolated integration check. Wix reads are explicit fixtures; SQL, worker,
// signature verification and course-list selection use the application code.
// No network, production credentials, real payments or customer data.
import assert from 'node:assert/strict';
import {resolveEcommerceMemberPayment} from '../lib/ecommerce-member-payments.js';
import {readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
import {generateKeyPair,exportSPKI,SignJWT} from 'jose';
import {verifyPaymentWebhook,normalizeCashierEvent,PRICING_PLANS_APP,PAYMENT_EVENT} from '../lib/wix-member-payments.js';
import {reconcilePendingMemberPayments} from '../lib/member-payment-worker.js';
import {processPermanentOrder} from '../lib/permanent-wix-server.js';
import {bookingAccessForDate} from '../lib/booking-access.js';

const db=await PGlite.create();
const checks=[];
const browserSnapshots=[];
const id=n=>`71000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const ids={site:id(1),order:id(2),plan:id(3),location:id(4),rule:id(5),january:id(6),february:id(7),course:id(8),buyer:id(9),form:id(10),submission:id(11)};
const {publicKey,privateKey}=await generateKeyPair('RS256');
const env={WIX_SITE_ID:ids.site,WIX_WEBHOOK_INSTANCE_ID:'isolated-course-test',WIX_PAYMENTS_PUBLIC_KEY:await exportSPKI(publicKey),WIX_API_KEY:'synthetic',SUPABASE_URL:'https://synthetic.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic',WIX_PERMANENT_PLANS_ENABLED:'true',WIX_MEMBER_PAYMENTS_ENABLED:'true'};
let order={id:ids.order,planId:ids.plan,type:'ONLINE',status:'ACTIVE',lastPaymentStatus:'PAID',startDate:'2027-01-04T00:00:00+01:00',updatedDate:'2027-01-04T10:00:00Z',buyer:{memberId:ids.buyer,contactId:ids.buyer},currentCycle:{index:1},pricing:{subscription:{cycleDuration:{unit:'WEEK',count:4}},prices:[{price:{total:'49',currency:'EUR'}}]},formData:{formId:ids.form,submissionId:ids.submission}};
const quote=value=>`"${String(value).replaceAll('"','""')}"`;
const rpcTypes={wix_receive_payment_notice:{source_site:'uuid',incoming:'jsonb'},wix_claim_payment_notices:{source_site:'uuid',batch_size:'integer'},wix_finish_payment_notice:{source_site:'uuid',receipt_id:'uuid',lease:'uuid',result_status:'text',result_message:'text'},wix_receive_member_payment:{payment:'jsonb'},wix_claim_member_payments:{batch_size:'integer',source_site:'uuid'},wix_finish_member_payment:{receipt_id:'uuid',lease_token:'uuid',result_status:'text',result_message:'text'},wix_confirm_member_payment:{proof:'jsonb'},wix_confirm_free_member_period:{proof:'jsonb'},wix_update_membership_access:{snapshot:'jsonb'},wix_apply_permanent_plan:{incoming:'jsonb'}};
async function rpc(name,body){
 const types=rpcTypes[name];assert.ok(types,`Unexpected RPC ${name}`);
 const entries=Object.entries(body),args=entries.map(([key],i)=>{assert.ok(types[key]);return `${quote(key)} => $${i+1}::${types[key]}`;});
 const values=entries.map(([key,value])=>types[key]==='jsonb'?JSON.stringify(value):value);
 await db.exec('set role service_role');
 try{
  const query=['wix_claim_member_payments','wix_claim_payment_notices'].includes(name)?`select * from public.${name}(${args})`:`select public.${name}(${args}) result`;
  const rows=(await db.query(query,values)).rows;
  return ['wix_claim_member_payments','wix_claim_payment_notices'].includes(name)?rows:rows[0].result;
 }finally{await db.exec('reset role');}
}
async function fetcher(url,options={}){
 const parsed=new URL(url),path=parsed.pathname;
 let result;
 if(parsed.hostname==='www.wixapis.com'){
  if(wixOffline)throw new Error('simulated outage');
  if(path==='/oauth2/token'){
   assert.equal(options.method,'POST');const body=JSON.parse(options.body);assert.equal(body.instance_id,env.WIX_MEMBER_READ_INSTANCE_ID);assert.equal(body.client_secret,'isolated-app-secret');oauthCalls++;
   return new Response(JSON.stringify({access_token:'isolated-token-only-never-a-real-token'}));
  }
  if(path==='/ecom/v1/orders/search'){
   assert.equal(options.method,'POST');const body=JSON.parse(options.body);
   assert.equal(body.search.filter['buyerInfo.memberId'],order.buyer.memberId);
   assert.deepEqual(body.search.filter['lineItems.catalogReference.catalogItemId'],{$hasSome:[order.planId]});
   return new Response(JSON.stringify({orders:[evidence.ecommerce],metadata:{hasNext:false}}));
  }
  if(options.method!=='GET')throw new Error('No Wix mutations allowed');
  if(path.startsWith('/ecom/'))assert.equal(new Headers(options.headers).get('Authorization'),'isolated-token-only-never-a-real-token');
  if(path==='/pricing-plans/v2/orders')return new Response(JSON.stringify({orders:[order]}));
  if(path===`/ecom/v1/orders/${evidence.ecommerce.id}`)result={order:evidence.ecommerce};
  else if(path===`/ecom/subscription-contracts/v1/subscription-contracts/${evidence.contract.id}`)result={subscriptionContract:evidence.contract};
  else if(path===`/ecom/v1/payments/orders/${evidence.ecommerce.id}`)result={orderTransactions:evidence.transactions};
  else if(path===`/pricing-plans/v2/orders/${order.id}`)result={order};
  else if(path.startsWith('/contacts/'))result={contact:{info:{name:{first:personName,last:''}}}};
  else if(path===`/form-submission-service/v4/submissions/${ids.submission}`)result={submission:purchase.submission};
  else throw new Error(`Unexpected Wix fixture ${path}`);
 }else if(parsed.hostname==='synthetic.invalid'){
  const resource=path.replace('/rest/v1/','');
  if(resource.startsWith('rpc/'))result=await rpc(resource.slice(4),JSON.parse(options.body));
  else{
   assert.match(resource,/^[a-z_]+$/);
   const filters=[],values=[];
   for(const [key,value] of parsed.searchParams){
    if(['select','order'].includes(key))continue;
    assert.ok(value.startsWith('eq.'),`Unsupported fixture filter ${key}`);
    values.push(value.slice(3));filters.push(`${quote(key)}=$${values.length}`);
   }
   await db.exec('set role service_role');
   try{result=(await db.query(`select row_to_json(t) result from (select * from public.${quote(resource)}${filters.length?' where '+filters.join(' and '):''}) t`,values)).rows.map(row=>row.result);}finally{await db.exec('reset role');}
  }
 }else throw new Error('External network prohibited in isolated check');
 return new Response(JSON.stringify(result),{status:200,headers:{'Content-Type':'application/json'}});
}
let wixOffline=false,oauthCalls=0,personName='Testmitglied';let eventSequence=100;
function event(cycle,status='APPROVED',amount=49,time=`2027-01-${cycle===1?'04':'31'}T12:00:00Z`,extra={}){
 return {id:id(eventSequence++),eventTime:time,wixAppId:PRICING_PLANS_APP,eventType:'TRANSACTION_STATUS_CHANGED',transactionStatusChangedEvent:{order:{wixAppOrderId:order.id},transaction:{id:`synthetic-cycle-${order.id}-${cycle}`,status,amount:{amount,currency:'EUR'},recurringPaymentDetails:{cycleNumber:cycle},...extra}}};
}
async function signed(value,instanceId=env.WIX_WEBHOOK_INSTANCE_ID){
 return new SignJWT({data:JSON.stringify({instanceId,eventType:PAYMENT_EVENT,data:JSON.stringify(value)})}).setProtectedHeader({alg:'RS256'}).setIssuedAt().setExpirationTime('5m').sign(privateKey);
}
async function deliver(value){
 const payment=await verifyPaymentWebhook(await signed(value),env);
 const receipt=await rpc('wix_receive_member_payment',{payment});
 const worker=await reconcilePendingMemberPayments(env,{fetcher});
 return {payment,receipt,worker};
}
async function rows(table){return (await db.query(`select row_to_json(t) result from public.${quote(table)} t`)).rows.map(row=>row.result);}
async function courseList(season){
 const source=readFileSync('app.js','utf8');
 const selection=source.slice(source.indexOf('function getParticipantsForCourse('),source.indexOf('function getStandaloneEntrySession('));
 const state={participants:await rows('participants'),attendanceSeasonId:season};
 return runInNewContext(`${selection}\ngetParticipantsForCourse(course,season)`,{state,course:ids.course,season});
}
async function browserSnapshot(key,label,seasonId,date,expectedNames){
 const tables={};
 for(const name of ['courses','seasons','participants','season_bookings','attendance_sessions','attendance_records','booking_day_windows','booking_access_blocks','wix_memberships','wix_period_entitlements','member_season_reservations','training_locations','season_locations'])tables[name]=await rows(name);
 browserSnapshots.push({key,label,seasonId,courseId:ids.course,date,expectedNames,tables});
}

let evidence=JSON.parse(readFileSync('.local-tools/member-payment-capture/ecommerce-snapshot.json','utf8'));
let purchase=JSON.parse(readFileSync('.local-tools/member-payment-capture/purchase-snapshot.json','utf8'));
// Minimized fields observed in the authenticated Wix webhook log. This is not
// a signed delivery receipt and must never be treated as one or re-signed.
const observedCashierEvent={wixAppId:'1380b703-ce81-ff05-f115-39571d94dfcd'};
assert.throws(()=>normalizeCashierEvent(observedCashierEvent,ids.site),error=>error.code==='PAYMENT_APP');
order=purchase.order;
Object.assign(ids,{site:'80cb1b80-5d9e-4b21-9244-92874f17eec8',order:order.id,plan:order.planId,buyer:order.buyer.memberId,form:order.formData.formId,submission:order.formData.submissionId,january:'128575bc-8586-4fb4-81c8-c3911984d982',course:'eef8a76c-9206-4671-8dfb-f52ed1c3640c'});
env.WIX_SITE_ID=ids.site;
env.WIX_MEMBER_READ_APP_SECRET='isolated-app-secret';
env.WIX_MEMBER_READ_INSTANCE_ID='351d50eb-7e14-4f32-9d9d-978a69566311';
try {
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.test_actor',true),'')::uuid$$;
 grant usage on schema public,auth to anon,authenticated,service_role;
 grant execute on function auth.uid() to anon,authenticated,service_role;set check_function_bodies=off;`);
 const schema=JSON.parse(readFileSync('.local-tools/production-schema.json','utf8'));let reset=false;
 await db.exec(schema.map(item=>{const first=item.ord>=30&&!reset;if(first)reset=true;return(first?'revoke all on all functions in schema public from public;\n':'')+item.ddl+';';}).join('\n'));
 for(const name of readdirSync('supabase/migrations').filter(n=>n.endsWith('.sql')).sort())await db.exec(readFileSync('supabase/migrations/'+name,'utf8'));

await db.query("insert into public.training_locations(id,name,capacity) values($1,'Brüggen – isoliert',12)",[ids.location]);
await db.query("insert into public.seasons(id,name,start_date,end_date,status) values($1,'Neujahrs-Season','2027-01-02','2027-01-29','geplant')",[ids.january]);
await db.query('insert into public.season_locations values($1,$2)',[ids.january,ids.location]);
await db.query("insert into public.courses(id,name,weekday,location_id) values($1,'BEATFIELD - Montags','Montag',$2)",[ids.course,ids.location]);
const dates=['2027-01-04','2027-01-11','2027-01-18','2027-01-25'];
for(const [i,date] of dates.entries())await db.query('insert into public.attendance_sessions(id,course_id,season_id,session_date) values($1,$2,$3,$4)',[id(80+i),ids.course,ids.january,date]);
await db.query("insert into public.wix_plan_rules(id,site_id,offer_id,label,location_id,package_type,model,valid_from,day_source,form_id,field_key,active,verified_at) values($1,$2,$3,'TRAIN MEMBER – ausschließlich lokal',$4,'1x TRAIN','MEMBER','2027-01-02','form',$5,'an_welchem_tag_moechtest_du_trainieren',true,now())",[ids.rule,ids.site,ids.plan,ids.location,ids.form]);

const details=evidence.transactions.payments[0].regularPaymentDetails;
const noticeEvent={id:id(701),eventTime:'2026-12-27T18:00:00Z',wixAppId:'1380b703-ce81-ff05-f115-39571d94dfcd',eventType:'TRANSACTION_UPDATED',transactionUpdatedEvent:{order:{id:details.paymentOrderId,wixAppOrderId:evidence.ecommerce.id},transaction:{id:details.gatewayTransactionId,status:'APPROVED',amount:{amount:49,currency:'EUR'}}}};
const raw=await signed(noticeEvent);
let count=0;const noCalls=async()=>{count++;throw Error('disabled network');};
assert.equal((await receiveMemberPayment(raw,applyReleasePolicy({...env,WIX_TRAIN_MEMBER_DISABLED:'true'}),{fetcher:noCalls})).disabled,true);
assert.equal((await runMemberPaymentCycle(applyReleasePolicy({...env,WIX_TRAIN_MEMBER_DISABLED:'true'}),{fetcher:noCalls})).disabled,true);assert.equal(count,0);
checks.push('hard release policy disables receive and retry before external calls');
await assert.rejects(receiveMemberPayment('invalid',env,{fetcher}),/verifiziert/);
assert.equal((await rows('wix_member_payment_inbox')).length,0);
await assert.rejects(receiveMemberPayment(raw,env,{fetcher:async(url)=>{
 assert.match(url,/rpc\/wix_receive_payment_notice$/);return new Response('{}',{status:503});
}}),e=>e.status===502);
assert.equal((await rows('wix_member_payment_inbox')).length,0);
assert.equal((await receiveMemberPayment(raw,env,{fetcher})).status,'queued');
await receiveMemberPayment(raw,env,{fetcher});assert.equal((await rows('wix_member_payment_inbox')).length,1);
await assert.rejects(receiveMemberPayment(await signed({...noticeEvent,transactionUpdatedEvent:{...noticeEvent.transactionUpdatedEvent,transaction:{...noticeEvent.transactionUpdatedEvent.transaction,amount:{amount:39,currency:'EUR'}}}}),env,{fetcher}),/Supabase/);
checks.push('invalid signatures write nothing; storage outage is never acknowledged; valid notices persist once; conflicting replay rejected');
wixOffline=true;await runMemberPaymentCycle(env,{fetcher});
let inbox=(await rows('wix_member_payment_inbox'))[0];assert.equal(inbox.status,'pending');assert.equal(inbox.attempts,1);assert.ok(Date.parse(inbox.next_attempt_at)>Date.now());assert.equal((await rows('season_bookings')).length,0);
checks.push('Wix outage persists pending notice and backoff without enrollment');
await browserSnapshot('automatic-outage','Wix-Ausfall: keine Teilnahme vor Zahlungsabgleich',ids.january,'2027-01-04',[]);
wixOffline=false;await db.exec("update public.wix_member_payment_inbox set next_attempt_at=now()-interval '1 second'");
env.MEMBER_CRON_SECRET='isolated-only-cron-secret-with-at-least-32-chars';
await assert.rejects(runMemberRetryJob({headers:{}},env,{fetcher}),/autorisiert/);
const retry=await runMemberRetryJob({headers:{authorization:'Bearer '+env.MEMBER_CRON_SECRET}},env,{fetcher});
assert.equal(oauthCalls,1);
assert.equal(retry.processed,1);assert.equal((await rows('season_bookings')).length,1);assert.equal((await rows('participants')).length,1);
for(const date of dates)await browserSnapshot('automatic-'+date,'Isolierte automatische Übernahme · '+date,ids.january,date,['Testmitglied']);
assert.equal((await courseList(ids.january)).length,1);assert.equal(Number((await rows('season_bookings'))[0].paid_amount),49);
checks.push('authenticated scheduler resolves eCommerce notice through journal, worker, SQL and four course dates');
await runMemberRetryJob({headers:{authorization:'Bearer '+env.MEMBER_CRON_SECRET}},env,{fetcher});
assert.equal((await rows('season_bookings')).length,1);assert.equal((await rows('wix_member_payment_events')).length,1);
checks.push('repeated scheduler cannot duplicate payment, participant or booking');
await receiveMemberPayment(await signed({...noticeEvent,id:id(702)}),env,{fetcher});
const claimed=await rpc('wix_claim_payment_notices',{source_site:ids.site,batch_size:3});assert.equal(claimed.length,1);
assert.equal((await rpc('wix_claim_payment_notices',{source_site:ids.site,batch_size:3})).length,0);
await db.exec("update public.wix_member_payment_inbox set lease_until=now()-interval '1 second' where status='processing'");
const reclaimed=await rpc('wix_claim_payment_notices',{source_site:ids.site,batch_size:3});assert.notEqual(reclaimed[0].lease_token,claimed[0].lease_token);
await rpc('wix_finish_payment_notice',{source_site:ids.site,receipt_id:claimed[0].event_id,lease:claimed[0].lease_token,result_status:'processed',result_message:'stale'});
assert.equal((await rows('wix_member_payment_inbox')).find(r=>r.event_id===claimed[0].event_id).status,'processing');
await db.exec("update public.wix_member_payment_inbox set lease_until=now()-interval '1 second' where status='processing'");
await runMemberPaymentCycle(env,{fetcher});assert.equal((await rows('season_bookings')).length,1);
checks.push('exclusive leases recover after crashes; stale completion cannot win');
await receiveMemberPayment(await signed({...noticeEvent,id:id(703)}),env,{fetcher});
const saved=order.planId;order.planId=id(777);await runMemberPaymentCycle(env,{fetcher});order.planId=saved;
assert.equal((await rows('wix_member_payment_inbox')).find(r=>r.event_id===id(703)).status,'review');assert.equal((await rows('season_bookings')).length,1);
checks.push('unresolvable contract remains visible for review without guessed mapping');
const originalBooking=(await rows('season_bookings'))[0],participant=(await rows('participants'))[0];
await db.query('insert into public.attendance_records(session_id,participant_id,present) values($1,$2,true)',[id(80),participant.id]);
await db.query('insert into public.beat_out_entries(session_id,participant_id,season_booking_id) values($1,$2,$3)',[id(81),participant.id,originalBooking.id]);
const historyBefore={attendance:await rows('attendance_records'),beatOuts:await rows('beat_out_entries'),participants:await rows('participants')};
order.status='CANCELED';order.autoRenewCanceled=true;order.endDate='2026-12-28T20:24:38Z';order.updatedDate=order.endDate;
evidence.contract.status='CANCELED';evidence.ecommerce.paymentStatus='FULLY_REFUNDED';
evidence.transactions.payments[0].regularPaymentDetails.status='REFUNDED';
evidence.transactions.payments[0].updatedDate='2026-12-28T20:20:55.204Z';
evidence.transactions.refunds=[{id:'505d6f0e-3829-4242-8337-38abd27cdc4c',createdDate:'2026-12-28T20:20:49.699Z',summary:{pending:false,refunded:{amount:'49'}},transactions:[{paymentId:evidence.transactions.payments[0].id,refundStatus:'SUCCEEDED',amount:{amount:'49'}}]}];
// No new refund webhook: an already processed paid notice is due for audit.
await db.exec("update public.wix_member_payment_inbox set next_attempt_at=now()-interval '1 second' where status='processed'");
await runMemberRetryJob({headers:{authorization:'Bearer '+env.MEMBER_CRON_SECRET}},env,{fetcher});
let booking=(await rows('season_bookings'))[0];
for(const date of dates)assert.equal(bookingAccessForDate(booking,date,'Montag',{blocks:await rows('booking_access_blocks')}),false);
assert.equal(Number(booking.paid_amount),0);assert.equal((await rows('wix_memberships'))[0].payment_status,'refunded');
assert.equal((await rows('wix_period_entitlements'))[0].status,'canceled');
assert.deepEqual({attendance:await rows('attendance_records'),beatOuts:await rows('beat_out_entries'),participants:await rows('participants')},historyBefore);
const eventCount=(await rows('wix_member_payment_events')).length;
for(let i=0;i<2;i++){
 evidence.transactions.payments[0].updatedDate='2026-12-29T10:00:00Z';
 await db.exec("update public.wix_member_payment_inbox set next_attempt_at=now()-interval '1 second' where status='processed'");
 await runMemberRetryJob({headers:{authorization:'Bearer '+env.MEMBER_CRON_SECRET}},env,{fetcher});
}
assert.equal((await rows('wix_member_payment_events')).length,eventCount);assert.equal((await rows('season_bookings')).length,1);
assert.equal(Number((await rows('season_bookings'))[0].paid_amount),0);
assert.deepEqual({attendance:await rows('attendance_records'),beatOuts:await rows('beat_out_entries'),participants:await rows('participants')},historyBefore);
checks.push('missing refund webhook recovered by scheduled authenticated reads after cancellation; all four Mondays blocked, net revenue zero, existing attendance and BEAT-OUT history retained');
checks.push('repeated real-refund-ID reconciliation creates no duplicate events, bookings or participants and cannot subtract twice');
await browserSnapshot('automatic-refund','Erstattung: Teilnahme gesperrt, Historie erhalten',ids.january,'2027-01-04',[]);
for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(db.query('select * from public.wix_member_payment_inbox'));await assert.rejects(db.query('select public.wix_claim_payment_notices($1,3)',[ids.site]));await db.exec('reset role');}
checks.push('frontend roles cannot read inbox or invoke write/claim RPCs');
// Replay authenticated production snapshots locally, without another purchase
// or any network. These files remain outside git and contain only needed data.
env.WIX_ECOM_RECOVERY_ENABLED='true';
const actualCases=JSON.parse(readFileSync('.local-tools/member-payment-capture/new-booking-cases.json','utf8'));
const voucherPath='.local-tools/member-payment-capture/petra-voucher-snapshot.json';
if(existsSync(voucherPath))actualCases.push(JSON.parse(readFileSync(voucherPath,'utf8')));
for(const [caseIndex,c] of actualCases.entries()){
 order=c.order;evidence={ecommerce:c.ecommerce,contract:c.contract,transactions:c.transactions};purchase={submission:c.submission};personName=c.name;
 Object.assign(ids,{order:order.id,plan:order.planId,course:c.courseId,submission:order.formData.submissionId,form:order.formData.formId});
 for(const course of c.courses??[{id:c.courseId,weekday:c.weekday}])await db.query('insert into public.courses(id,name,weekday,location_id) values($1,$2,$3,$4) on conflict(id) do nothing',[course.id,'BEATFIELD - '+course.weekday,course.weekday,ids.location]);
 if(c.model==='FLEX')await db.query("insert into public.wix_plan_rules(id,site_id,offer_id,label,location_id,package_type,model,valid_from,day_source,form_id,field_key,active,verified_at) values($1,$2,$3,'FLEX isoliert',$4,$5,'FLEX','2027-01-02','form',$6,$7,true,now())",[id(990+caseIndex),ids.site,ids.plan,ids.location,c.packageType??'1x TRAIN',ids.form,c.fieldKey??'an_welchem_tag_moechtest_du_trainieren']);
 const imported=await processPermanentOrder(env,ids.order,{preview:false,cycleNumber:1,fetcher});assert.equal(imported.status,'imported',JSON.stringify(imported));
 const entitlement=(await rows('wix_period_entitlements')).find(x=>x.order_id===ids.order);
 const b=(await rows('season_bookings')).find(x=>x.id===entitlement.season_booking_id);assert.equal(Number(b.paid_amount),c.expectedAmount??49);
 assert.deepEqual(b.selected_days,c.days??[c.weekday]);
 const actualCourseIds=(await rows('participants')).filter(p=>p.season_booking_id===b.id).map(p=>p.course_id).sort();
 assert.deepEqual(actualCourseIds,(c.courses??[{id:c.courseId}]).map(x=>x.id).sort());
 for(const date of c.dates)assert.equal(bookingAccessForDate(b,date,new Intl.DateTimeFormat('de-DE',{weekday:'long',timeZone:'Europe/Berlin'}).format(new Date(date+'T12:00:00Z')),{blocks:await rows('booking_access_blocks')}),true);
 const counts={bookings:(await rows('season_bookings')).length,participants:(await rows('participants')).length,events:(await rows('wix_member_payment_events')).length};
 await processPermanentOrder(env,ids.order,{preview:false,cycleNumber:1,fetcher});
 assert.deepEqual({bookings:(await rows('season_bookings')).length,participants:(await rows('participants')).length,events:(await rows('wix_member_payment_events')).length},counts);
 await browserSnapshot('actual-'+c.model,'API-bestätigte '+c.model+' Buchung · '+c.weekday,ids.january,c.dates[0],[c.name]);
 checks.push('actual '+(c.packageType??'TRAIN')+' '+c.model+' purchase snapshot: correct '+c.dates.length+' dates, '+(c.expectedAmount??49)+' EUR, no duplicate on retry');
}
const report={checkedAt:new Date().toISOString(),scope:'isolated PGlite, exported production schema, stored Wix snapshots and synthetic signed notices; no network',passed:checks.length,checks,productionAutomationEnabled:false,purchasesCreated:0,chargesCreated:0,websiteChanges:false};
writeFileSync('docs/test-results/automatic-member-pipeline.json',JSON.stringify(report,null,2));
writeFileSync('.local-tools/automatic-member-browser-fixtures.json',JSON.stringify(browserSnapshots));console.log(JSON.stringify(report));
}finally{await db.close();}



