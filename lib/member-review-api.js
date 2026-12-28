import {dbRequest,WixError} from './wix-server.js';
import {memberReviewRows,manualMemberReconcile,manualMemberWritesReleased} from './member-review.js';
export async function memberReviewResponse(req,env){
  if(req.method==='POST'){
   if(JSON.stringify(req.body??{}).length>4096)throw new WixError(413,'Anfrage zu groß.');
   if(!['check','apply'].includes(req.body?.action))throw new WixError(400,'Unbekannte Aktion.');
   return await manualMemberReconcile(env,{ecommerceOrderId:req.body.ecommerceOrderId,pricingOrderId:req.body.pricingOrderId,preview:req.body.action==='check'},{allowCommit:manualMemberWritesReleased});
  }
  const list=async table=>{const rows=[];for(let offset=0;offset<5000;offset+=500){const part=await dbRequest(env,`${table}?site_id=eq.${env.WIX_SITE_ID}&order=id&limit=500&offset=${offset}`);rows.push(...part);if(part.length<500)return rows;}throw new WixError(409,'Zu viele Einträge für eine vollständige Übersicht. Zeitraum bitte eingrenzen.');};
  // Payment events use event_id instead of id; explicit stable ordering.
  const eventList=async()=>{const rows=[];for(let offset=0;offset<5000;offset+=500){const p=await dbRequest(env,`wix_member_payment_events?site_id=eq.${env.WIX_SITE_ID}&order=event_id&limit=500&offset=${offset}`);rows.push(...p);if(p.length<500)return rows;}throw new WixError(409,'Zu viele Zahlungsereignisse. Zeitraum bitte eingrenzen.');};
  const [memberships,events,allReviews,allEntitlements,seasons,rules]=await Promise.all([list('wix_memberships'),eventList(),list('wix_plan_reviews'),list('wix_period_entitlements'),dbRequest(env,'seasons?select=id,name&order=id&limit=5000'),list('wix_plan_rules')]);
  const memberOffers=new Set(rules.filter(r=>r.model==='MEMBER').map(r=>r.offer_id));
  const reviews=allReviews.filter(r=>memberOffers.has(r.offer_id)),entitlements=allEntitlements.filter(e=>e.model==='MEMBER');
  const inbox=[];
  for(let offset=0;offset<5000;offset+=500){
   const page=await dbRequest(env,`wix_member_payment_inbox?site_id=eq.${env.WIX_SITE_ID}&status=neq.processed&order=event_id&limit=500&offset=${offset}`);
   inbox.push(...page);if(page.length<500)break;
   if(offset===4500)throw new WixError(409,'Zu viele offene Zahlungszustellungen. Zeitraum bitte eingrenzen.');
  }
  const unresolved=inbox.map(n=>({orderId:n.notice.ecommerce_order_id,ecommerceOrderId:n.notice.ecommerce_order_id,name:'Zahlungszustellung noch nicht zugeordnet',package:'MEMBER',season:'Noch nicht zugeordnet',
   status:n.status==='review'?'review':'processing',label:n.status==='review'?'Prüfung erforderlich':'Zahlungsabgleich ausstehend',message:n.last_result??'Dauerhaft gespeichert; Abgleich wird wiederholt.',amount:n.notice.amount??null,currency:n.notice.currency??'EUR',cycle:null,updatedAt:n.notice.event_time}));
  return {rows:[...memberReviewRows({memberships,events,reviews,entitlements,seasons}),...unresolved],manualWritesEnabled:manualMemberWritesReleased,automaticEnabled:false};
}
