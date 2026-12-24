import {dbRequest,wixRequest,importWix,validId,WixError} from './wix-server.js';
export async function syncPlanPage(env,fetcher=fetch,{offset=0}={}){
  if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)throw new WixError(400,'Ungültige Synchronisierungsposition.');
  const legacy=await dbRequest(env,`wix_mappings?site_id=eq.${env.WIX_SITE_ID}&kind=eq.plan&active=eq.true&select=offer_id`,undefined,fetcher);
  const permanent=env.WIX_PERMANENT_PLANS_ENABLED==='true'?await dbRequest(env,`wix_plan_rules?site_id=eq.${env.WIX_SITE_ID}&active=eq.true&select=offer_id`,undefined,fetcher):[];
  const offers=new Set([...legacy,...permanent].map(m=>m.offer_id).filter(validId));
  const result=await wixRequest(env,`/pricing-plans/v2/orders?limit=10&offset=${offset}`,undefined,fetcher,'Wix-Preisplanliste');
  if(!Array.isArray(result.orders))throw new WixError(502,'Wix-Preisplanliste ist ungültig.');
  const orders=result.orders.filter(o=>validId(o.id)&&offers.has(o.planId)),outcomes=[];
  for(let i=0;i<orders.length;i+=3){outcomes.push(...await Promise.all(orders.slice(i,i+3).map(async order=>{
    try {return await importWix(env,'plan',order.id,fetcher);}catch{
      if(env.WIX_PERMANENT_PLANS_ENABLED==='true')await dbRequest(env,'rpc/wix_queue_import',{site:env.WIX_SITE_ID,import_kind:'plan',external:order.id},fetcher);
      return {status:'failed'};
    }
  })));}
  const applied=outcomes.filter(r=>r.status==='imported').length,needsReview=outcomes.filter(r=>['pending','review','payment_pending'].includes(r.status)).length,failed=outcomes.filter(r=>r.status==='failed').length;
  return {status:'synced',message:`${orders.length} passende Aufträge abgeglichen · ${applied} übernommen · ${needsReview} zur Prüfung · ${failed} zur Wiederholung.`,processed:orders.length,applied,needsReview,failed,
    scanned:result.orders.length,hasMore:result.orders.length===10,nextOffset:offset+result.orders.length};
}
