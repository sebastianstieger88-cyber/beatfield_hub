import test from 'node:test';
import assert from 'node:assert/strict';
import {wixSettings} from '../lib/wix-server.js';
import {reconcilePendingMemberPayments} from '../lib/member-payment-worker.js';
import {reconcileImportJobs} from '../lib/wix-import-worker.js';

test('release candidate disables both automatic paths even with stale enabled host settings',async()=>{
  const raw={SUPABASE_URL:'https://synthetic.invalid',SUPABASE_ANON_KEY:'synthetic',SUPABASE_SERVICE_ROLE_KEY:'synthetic',WIX_SITE_ID:'synthetic',WIX_API_KEY:'synthetic',WIX_WEBHOOK_SECRET:'x'.repeat(32),WIX_MEMBER_PAYMENTS_ENABLED:'true',WIX_PERMANENT_PLANS_ENABLED:'true'};
  const env=wixSettings(raw);
  assert.equal(env.WIX_MEMBER_PAYMENTS_ENABLED,'false');
  assert.equal(env.WIX_PERMANENT_PLANS_ENABLED,'false');
  assert.equal(raw.WIX_MEMBER_PAYMENTS_ENABLED,'true');
  const noNetwork=()=>{throw new Error('Disabled worker attempted network access');};
  assert.equal((await reconcilePendingMemberPayments(env,{fetcher:noNetwork})).disabled,true);
  assert.equal((await reconcileImportJobs(env,{fetcher:noNetwork})).disabled,true);
  assert.equal(env.WIX_SITE_ID,raw.WIX_SITE_ID);
});
