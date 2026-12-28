import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memberCronAuthorized,runMemberRetryJob} from '../lib/member-retry-job.js';
import {applyReleasePolicy} from '../lib/release-policy.js';
import {PGlite} from '@electric-sql/pglite';
const env={MEMBER_CRON_SECRET:'synthetic-cron-secret-with-at-least-32-characters',WIX_MEMBER_PAYMENTS_ENABLED:'true',WIX_PERMANENT_PLANS_ENABLED:'true'};
test('scheduler uses its separate exact bearer secret; release remains fail closed',async()=>{
 for(const value of [undefined,'Bearer short',env.MEMBER_CRON_SECRET,'Bearer '+env.MEMBER_CRON_SECRET+'x'])assert.equal(memberCronAuthorized({headers:{authorization:value}},env),false);
 assert.equal(memberCronAuthorized({headers:{authorization:'Bearer '+env.MEMBER_CRON_SECRET}},{...env,MEMBER_CRON_SECRET:'short'}),false);
 let calls=0;
 await assert.rejects(runMemberRetryJob({headers:{}},env,{fetcher:async()=>{calls++;}}),e=>e.status===401);
 const result=await runMemberRetryJob({headers:{authorization:'Bearer '+env.MEMBER_CRON_SECRET}},applyReleasePolicy(env),{fetcher:async()=>{calls++;}});
 assert.equal(result.disabled,true);assert.equal(calls,0);
});
test('prepared five-minute scheduler is inactive, uses Vault and calls only MEMBER endpoint',()=>{
 const sql=readFileSync(new URL('../docs/wix/member-retry-job.sql',import.meta.url),'utf8');
 assert.match(sql,/\*\/5 \* \* \* \*/);assert.match(sql,/cron\.alter_job\(job,active:=false\)/);
 assert.match(sql,/vault\.decrypted_secrets/);assert.match(sql,/api\/wix-member-reconcile/);
 assert.doesNotMatch(sql,/active:=true|api\/wix-import|api\/wix-webhook/);
});
test('scheduler SQL executes idempotently and reads its secret only when the isolated job runs',async()=>{
 const db=await PGlite.create();
 try{
  // Contract-compatible local stand-ins; no cron daemon, Vault or HTTP network.
  await db.exec(`create schema cron;create schema vault;create schema net;
   create table cron.job(jobid bigserial primary key,jobname text unique,schedule text,command text,active boolean default true);
   create table vault.decrypted_secrets(name text,decrypted_secret text);
   create table net.requests(url text,headers jsonb,timeout integer);
   create function cron.schedule(n text,s text,c text) returns bigint language sql as $$
    insert into cron.job(jobname,schedule,command) values(n,s,c) on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning jobid $$;
   create function cron.alter_job(job_id bigint,active boolean) returns void language sql as $$update cron.job set active=alter_job.active where jobid=job_id$$;
   create function net.http_get(url text,headers jsonb,timeout_milliseconds integer) returns bigint language plpgsql as $$
    begin insert into net.requests values(url,headers,timeout_milliseconds);return 1;end $$;`);
  const sql=readFileSync(new URL('../docs/wix/member-retry-job.sql',import.meta.url),'utf8');
  await db.exec(sql);await db.exec(sql);
  const jobs=(await db.query('select * from cron.job')).rows;
  assert.equal(jobs.length,1);assert.equal(jobs[0].active,false);assert.equal(jobs[0].schedule,'*/5 * * * *');
  await assert.rejects(db.exec(jobs[0].command));
  await db.query('insert into vault.decrypted_secrets values($1,$2)',['member_retry_cron_secret',env.MEMBER_CRON_SECRET]);
  assert.ok(!jobs[0].command.includes(env.MEMBER_CRON_SECRET));
  await db.exec(jobs[0].command);
  const requests=(await db.query('select * from net.requests')).rows;
  assert.equal(requests.length,1);assert.equal(requests[0].url,'https://project-exd6c.vercel.app/api/wix-member-reconcile');
  assert.equal(requests[0].headers.Authorization,'Bearer '+env.MEMBER_CRON_SECRET);
 }finally{await db.close();}
});

