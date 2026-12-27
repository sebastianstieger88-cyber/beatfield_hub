import test from 'node:test';
import assert from 'node:assert/strict';
import {memberReviewRows,manualMemberReconcile,manualMemberWritesReleased} from '../lib/member-review.js';
import {reviewListMarkup} from '../features/member-review-ui.js';
import {memberReviewResponse} from '../lib/member-review-api.js';
const id='11111111-1111-4111-8111-111111111111';
const paid={order_id:id,transaction_id:'tx',event_time:'2027-01-30T12:00:00Z',cycle_number:2,status:'paid',amount:39.2,currency:'EUR'};
test('overview keeps latest cycle, later success and refunds distinct from imported history',()=>{
 const history={order_id:id,period_start:'2027-01-02',status:'confirmed',payment_reference:'first'};
 const row=data=>memberReviewRows({entitlements:[history],...data})[0];
 assert.equal(row({events:[{...paid,status:'failed'}]}).status,'failed');
 assert.equal(row({events:[paid,{...paid,status:'failed',event_time:'2027-01-30T11:00:00Z'}]}).status,'processing');
 assert.equal(row({events:[paid,{...paid,status:'refunded',event_time:'2027-02-01T11:00:00Z'}]}).status,'refunded');
 assert.equal(row({events:[paid,{...paid,transaction_id:'second'}]}).status,'review');
 assert.equal(row({events:[{...paid,currency:'USD'}]}).status,'review');
 assert.equal(row({events:[paid],entitlements:[{...history,period_start:'2027-01-30',payment_reference:'tx'}]}).status,'confirmed');
 assert.equal(memberReviewRows({events:[paid,paid]}).length,1);
});
test('overview separates missing mapping, shifted Season, pause and missing payment',()=>{
 const review=code=>memberReviewRows({reviews:[{order_id:id,status:'review',decision:{code,message:'Prüfen'}}]})[0];
 assert.equal(review('RULE_INACTIVE').status,'mapping');assert.equal(review('SEASON_SHIFT').status,'season');
 assert.equal(memberReviewRows({memberships:[{order_id:id,status:'paused'}]})[0].status,'paused');
 assert.equal(memberReviewRows({memberships:[{order_id:id,status:'pending_payment'}]})[0].status,'pending');
 assert.deepEqual(memberReviewRows(),[]);
});
test('manual writes are off and rejected before any external request',async()=>{
 assert.equal(manualMemberWritesReleased,false);let requests=0;
 await assert.rejects(manualMemberReconcile({}, {ecommerceOrderId:id,preview:false},{fetcher:()=>{requests++;throw Error('network');}}),e=>e.status===409);
 await assert.rejects(manualMemberReconcile({}, {ecommerceOrderId:'invalid'},{fetcher:()=>{requests++;}}),e=>e.status===400);
 assert.equal(requests,0);
 await assert.rejects(memberReviewResponse({method:'POST',body:{action:'apply',ecommerceOrderId:id,allowCommit:true}},{}),e=>e.status===409);
 await assert.rejects(memberReviewResponse({method:'POST',body:{action:'charge',ecommerceOrderId:id}},{}),e=>e.status===400);
});
test('overview escapes names, messages and identifiers and provides an empty state',()=>{
 const html=reviewListMarkup([{name:'<img onerror=attack>',package:'MEMBER',season:'<script>',orderId:'" onclick="bad',status:'review',label:'Prüfen',message:'<b>bad</b>',amount:49,currency:'EUR',cycle:1}]);
 assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<script>'));assert.ok(html.includes('&quot;'));
 assert.match(reviewListMarkup([]),/Keine passenden/);
});
