// Isolated SQL integration check using schema definitions only, no customer rows.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
const db=await PGlite.create();
const id=n=>`72000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const migration=readFileSync('supabase/migrations/20261225104742_resolve_ended_wix_orders.sql','utf8');
let passed=0;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 grant usage on schema public,auth to anon,authenticated,service_role;set check_function_bodies=off;`);
 const schema=JSON.parse(readFileSync('.local-tools/production-schema.json','utf8'));
 await db.exec(schema.map(item=>item.ddl+';').join('\n'));
 await db.exec(migration);await db.exec(migration); // deployment is idempotent
 await db.query(`insert into public.courses(id,name,weekday) values($1,'Synthetic Saturday','Samstag')`,[id(1)]);
 await db.query(`insert into public.seasons(id,name,start_date,end_date) values($1,'Synthetic Past Season','2026-09-01','2026-09-30')`,[id(2)]);
 await db.query(`insert into public.season_bookings(id,season_id,full_name,package_type,selected_days,paid_amount) values($1,$2,'Synthetic Person','1x TRAIN',array['Samstag'],39.20)`,[id(3),id(2)]);
 await db.query(`insert into public.participants(id,course_id,season_id,season_booking_id,full_name) values($1,$2,$3,$4,'Synthetic Person')`,[id(4),id(1),id(2),id(3)]);
 await db.query(`insert into public.attendance_sessions(id,course_id,season_id,session_date) values($1,$2,$3,'2026-09-12')`,[id(5),id(1),id(2)]);
 await db.query(`insert into public.attendance_records(session_id,participant_id,present) values($1,$2,true)`,[id(5),id(4)]);
 const data=async()=>JSON.stringify(await Promise.all(['season_bookings','participants','attendance_records'].map(async table=>(await db.query('select to_jsonb(t) row from public.'+table+' t order by to_jsonb(t)::text')).rows)));
 const before=await data();
 const payload={site_id:id(6),kind:'plan',external_id:id(7),offer_id:id(8),source_updated_at:'2026-10-01T10:00:00Z',source_status:'ENDED',action:'review',paid_amount:39.2,revenue_source:{paymentStatus:'PAID'},reason:'Ended order'};
 await db.query(`insert into public.wix_imports(site_id,kind,external_id,offer_id,source_updated_at,payload,status,target_id,target_type) values($1,'plan',$2,$3,$4,$5,'review',$6,'season')`,[id(6),id(7),id(8),payload.source_updated_at,JSON.stringify(payload),id(3)]);
 const apply=async p=>(await db.query('select public.wix_apply_import($1::jsonb) result',[JSON.stringify(p)])).rows[0].result;
 assert.equal((await apply(payload)).status,'ignored');
 assert.equal((await db.query('select target_id from public.wix_imports where external_id=$1',[id(7)])).rows[0].target_id,id(3));passed++;
 assert.equal(await data(),before);passed++;
 assert.equal((await apply({...payload,external_id:id(9),paid_amount:0})).status,'ignored');assert.equal(await data(),before);passed++;
 assert.equal((await apply(payload)).status,'ignored');assert.equal(await data(),before);passed++;
 assert.equal((await apply({...payload,external_id:id(10),kind:'booking'})).status,'pending');passed++;
 await db.query(`insert into public.wix_mappings(site_id,kind,offer_id,label,booking_type,season_id,package_type,course_ids) values($1,'plan',$2,'Synthetic mapping','season',$3,'1x TRAIN',array[$4::uuid])`,[id(6),id(8),id(2),id(1)]);
 assert.equal((await apply({...payload,external_id:id(11),source_status:'ACTIVE',reason:'Payment failed'})).status,'review');passed++;
 assert.equal((await apply({...payload,external_id:id(11),source_updated_at:'2026-09-01T10:00:00Z'})).status,'review');passed++;
 assert.equal((await apply({...payload,external_id:id(12),revenue_source:{paymentStatus:'FAILED'}})).status,'review');passed++;
 writeFileSync('docs/test-results/ended-imports.json',JSON.stringify({checkedAt:new Date().toISOString(),passed,productionDataUsed:false,historyAndRevenueUnchanged:true,repeatedDeliverySafe:true,staleDeliverySafe:true,nonEndedProblemsStillRequireReview:true},null,2));
 console.log(JSON.stringify({passed,historyAndRevenueUnchanged:true}));
}finally{await db.close();}
