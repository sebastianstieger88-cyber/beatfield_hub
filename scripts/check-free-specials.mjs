// Full legacy SQL schema, synthetic people only, no network or production writes.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
const db=await PGlite.create();const id=n=>`73000000-0000-4000-8000-${String(n).padStart(12,'0')}`;let passed=0;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 grant usage on schema public,auth to anon,authenticated,service_role;set check_function_bodies=off;`);
 const schema=JSON.parse(readFileSync('.local-tools/production-schema.json','utf8'));
 await db.exec(schema.map(item=>item.ddl+';').join('\n'));
 for(const name of readdirSync('supabase/migrations').filter(n=>n.endsWith('.sql')).sort())await db.exec(readFileSync('supabase/migrations/'+name,'utf8'));
 await db.query(`insert into public.courses(id,name,weekday,time,special_date) values($1,'Synthetic Brueggen','Sonntag','10:00','2027-01-03'),($2,'Synthetic Waldniel','Sonntag','10:00','2027-01-10'),($3,'Regular Saturday','Samstag','09:30',null)`,[id(1),id(2),id(3)]);
 await db.query(`insert into public.attendance_sessions(id,course_id,session_date) values($1,$2,'2027-01-03'),($3,$4,'2027-01-10')`,[id(4),id(1),id(5),id(2)]);
 await db.query(`insert into public.wix_mappings(site_id,kind,offer_id,label,booking_type,course_ids) values($1,'booking',$2,'Synthetic Brueggen','special',array[$3::uuid]),($1,'booking',$4,'Synthetic Waldniel','special',array[$5::uuid])`,[id(6),id(7),id(1),id(8),id(2)]);
 for(let i=0;i<17;i++){
  const incoming={site_id:id(6),kind:'booking',external_id:id(100+i),offer_id:id(i<11?7:8),source_updated_at:'2026-12-25T10:00:00Z',starts_at:i<11?'2027-01-03T09:00:00Z':'2027-01-10T09:00:00Z',action:'upsert',full_name:'Synthetic Special '+i};
  for(let n=0;n<2;n++)assert.equal((await db.query('select public.wix_apply_import($1::jsonb) result',[JSON.stringify(incoming)])).rows[0].result.status,'imported');
 }
 const counts=(await db.query('select course_id,count(*)::int count from public.drop_in_bookings group by course_id order by course_id')).rows;
 assert.deepEqual(counts,[{course_id:id(1),count:11},{course_id:id(2),count:6}]);passed++;
 assert.equal((await db.query("select count(*)::int count from public.drop_in_bookings where booking_provider<>'special'")).rows[0].count,0);passed++;
 assert.equal((await db.query('select count(*)::int count from public.season_bookings')).rows[0].count,0);passed++;
 await assert.rejects(db.query("insert into public.attendance_sessions(course_id,session_date) values($1,'2027-01-10')",[id(1)]));passed++;
 await assert.rejects(db.query("insert into public.drop_in_bookings(course_id,attendance_session_id,full_name,booking_provider) values($1,$2,'Synthetic Paid','dropin')",[id(1),id(4)]));passed++;
 await assert.rejects(db.query("insert into public.drop_in_bookings(course_id,attendance_session_id,full_name,booking_provider) values($1,$2,'Synthetic Wrong Session','special')",[id(1),id(5)]));passed++;
 await assert.rejects(db.query("insert into public.drop_in_bookings(course_id,full_name,booking_provider) values($1,'Synthetic Wrong Course','special')",[id(3)]));passed++;
 assert.equal((await db.query('select count(*)::int count from public.wix_member_payment_events')).rows[0].count,0);passed++;
 writeFileSync('docs/test-results/free-specials-integration.json',JSON.stringify({checkedAt:new Date().toISOString(),passed,imported:17,duplicateDeliveryCount:17,uniqueBookings:17,brueggen:11,waldniel:6,allSpecialFree:true,memberEvents:0,productionWrites:false},null,2));
 console.log(JSON.stringify({passed,uniqueBookings:17,brueggen:11,waldniel:6}));
}finally{await db.close();}
