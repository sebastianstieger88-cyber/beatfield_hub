import test from 'node:test';
import assert from 'node:assert/strict';
import {memberReadFetcher} from '../lib/member-read-access.js';
const env={WIX_SITE_ID:'80cb1b80-5d9e-4b21-9244-92874f17eec8',WIX_MEMBER_READ_INSTANCE_ID:'351d50eb-7e14-4f32-9d9d-978a69566311',WIX_MEMBER_READ_APP_SECRET:'synthetic-secret'};
const order='bb82bbc4-8265-4eaa-9e6d-64c395eb5f60';
test('OAuth applies only to allowed eCommerce GETs and shares one token within a preview',async()=>{
 const calls=[];
 const transport=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(url.endsWith('/oauth2/token')?{access_token:'synthetic-access-token-with-length'}:{}),{status:200});};
 const read=memberReadFetcher(env,transport);
 await Promise.all([read(`https://www.wixapis.com/ecom/v1/orders/${order}`,{method:'GET',headers:{Authorization:'old','wix-site-id':env.WIX_SITE_ID}}),read(`https://www.wixapis.com/ecom/v1/payments/orders/${order}`,{method:'GET'})]);
 assert.equal(calls.filter(c=>c.url.endsWith('/oauth2/token')).length,1);
 for(const call of calls.filter(c=>c.options.method==='GET')){assert.equal(call.options.headers.get('Authorization'),'synthetic-access-token-with-length');assert.equal(call.options.headers.has('wix-site-id'),false);}
 const original={method:'GET',headers:{Authorization:'original'}};
 await read('https://www.wixapis.com/pricing-plans/v2/orders/'+order,original);
 assert.equal(calls.at(-1).options,original);
 for(const [path,opts] of [[`/ecom/v1/orders/${order}`,{method:'POST'}],[`/ecom/v1/orders/${order}?other=1`,{method:'GET'}],['/ecom/v1/orders',{method:'GET'}]])await assert.rejects(read('https://www.wixapis.com'+path,opts),e=>e.status===403);
 assert.equal(calls.length,4);
});
test('missing secret keeps current access; mismatched installation and invalid token fail closed',async()=>{
 const transport=async()=>new Response('{}');
 assert.equal(memberReadFetcher({},transport),transport);
 assert.throws(()=>memberReadFetcher({...env,WIX_SITE_ID:order},transport),e=>e.status===503);
 assert.throws(()=>memberReadFetcher({...env,WIX_MEMBER_READ_INSTANCE_ID:order},transport),e=>e.status===503);
 await assert.rejects(memberReadFetcher(env,transport)(`https://www.wixapis.com/ecom/v1/orders/${order}`,{method:'GET'}),e=>e.status===502);
});
test('OAuth permits the read-only order-search POST but no payment or refund mutation',async()=>{
 let calls=0;
 const read=memberReadFetcher(env,async(url)=>{calls++;return new Response(JSON.stringify(url.endsWith('/oauth2/token')?{access_token:'synthetic-access-token-with-length'}:{}));});
 await read('https://www.wixapis.com/ecom/v1/orders/search',{method:'POST',body:JSON.stringify({search:{cursorPaging:{limit:50}}})});
 assert.equal(calls,2);
 for(const path of ['/ecom/v1/payments/refund','/ecom/v1/orders','/ecom/v1/orders/search?write=true'])
  await assert.rejects(read('https://www.wixapis.com'+path,{method:'POST',body:'{}'}),e=>e.status===403);
 assert.equal(calls,2);
});
