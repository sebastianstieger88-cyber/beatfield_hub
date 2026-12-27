import {memberReviewResponse} from '../lib/member-review-api.js';
import {wixSettings,requireAdmin,dbRequest,wixRequest,validId,WixError,wixRespondError} from '../lib/wix-server.js';
import {permanentContext,processPermanentOrder,permanentEnabled} from '../lib/permanent-wix-server.js';
import {berlinDate,normalizeDays,PlanReview} from '../lib/permanent-plans.js';
import {sessionCapacity,seasonAvailability} from '../lib/season-capacity.js';
import {staffSession} from '../lib/training-data.js';
import {resolveWixPlanOrder} from '../lib/wix-server.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (!['GET','POST'].includes(req.method)) {res.setHeader('Allow','GET, POST');return res.status(405).end();}
  try {
    const env = wixSettings(); const actor = await requireAdmin(req,env);
    if(new URL(req.url,'http://localhost').searchParams.get('view')==='member-review')return res.status(200).json(await memberReviewResponse(req,env));
    if (req.method === 'GET') {
      const context = await permanentContext(env);
      const reviews = await dbRequest(env,`wix_plan_reviews?site_id=eq.${env.WIX_SITE_ID}&order=updated_at.desc&limit=100`);
      const memberships=await dbRequest(env,`wix_memberships?site_id=eq.${env.WIX_SITE_ID}&order=full_name&limit=500`);
      return res.status(200).json({...context,reviews,memberships,enabled:permanentEnabled(env),siteId:env.WIX_SITE_ID});
    }
    if (JSON.stringify(req.body ?? {}).length > 4096) throw new WixError(413,'Anfrage zu groß.');
    const {action,id} = req.body ?? {};
    if (action === 'capacity') {
      const {seasonId,locationId} = req.body;
      if (!validId(seasonId) || !validId(locationId)) throw new WixError(400,'Standort und Season auswählen.');
      const context=await permanentContext(env);
      const paged=async(resource)=>{const all=[];for(let offset=0;offset<10000;offset+=500){const part=await dbRequest(env,`${resource}&limit=500&offset=${offset}`);all.push(...part);if(part.length<500)return all;}throw new WixError(409,'Datenumfang zu groß. Bitte Termine eingrenzen.');};
      const [sessions,bookings,participants,trials,dropins,reservations,entitlements,windows,blocks]=await Promise.all([
        paged(`attendance_sessions?season_id=eq.${seasonId}&order=id`),paged('season_bookings?order=id'),
        paged('participants?order=id'),
        paged('trial_requests?order=id'),paged('drop_in_bookings?order=id'),
        paged(`member_season_reservations?season_id=eq.${seasonId}&order=id`),paged(`wix_period_entitlements?season_id=eq.${seasonId}&order=id`),
        paged('booking_day_windows?order=id'),paged('booking_access_blocks?order=id'),
      ]);
      const sessionIds=sessions.map(s=>s.id);
      const related=async table=>{const rows=[];for(let i=0;i<sessionIds.length;i+=50){rows.push(...await paged(`${table}?session_id=in.(${sessionIds.slice(i,i+50).join(',')})&order=id`));}return rows;};
      const [beatOuts,exclusions]=await Promise.all([related('beat_out_entries'),related('session_exclusions')]);
      // Include both directions; overrides can cross course and season boundaries.
      const overrides=await paged('session_overrides?order=id');
      const data={...context,bookings,participants,trials,dropins,reservations,entitlements,beatOuts,exclusions,overrides,windows,blocks};
      const rows=sessions.filter(s=>context.courses.some(c=>c.id===s.course_id&&c.location_id===locationId)).map(s=>sessionCapacity(s,data));
      return res.status(200).json({rows,summary:seasonAvailability(rows)});
    }
    if (!validId(id)) throw new WixError(400,'Gültige Wix-ID erforderlich.');
    if(action==='link-booking'){
      if(!validId(req.body.bookingId))throw new WixError(400,'Vorhandene Season-Teilnahme auswählen.');
      const order=await resolveWixPlanOrder(env,id);
      const identity=order.buyer?.memberId?`member:${order.buyer.memberId}`:order.buyer?.contactId?`contact:${order.buyer.contactId}`:null;
      if(!identity)throw new WixError(409,'Bestellung enthält keine stabile Wix-Kunden-ID.');
      return res.status(200).json(await dbRequest(env,'rpc/wix_link_existing_booking',{actor,link:{site_id:env.WIX_SITE_ID,order_id:order.id,
        period_start:berlinDate(req.body.start),season_booking_id:req.body.bookingId,
        customer_key:req.body.beneficiary===true?`booking-person:${req.body.bookingId}`:identity,reason:String(req.body.reason??'').trim()}}));
    }
    if(action==='next-days') {
      const members=await dbRequest(env,`wix_memberships?id=eq.${id}&site_id=eq.${env.WIX_SITE_ID}`);
      if(!members[0])throw new WixError(404,'Mitgliedschaft nicht gefunden.');
      const days=normalizeDays(req.body.days,members[0].package_type);
      const {query}=await staffSession(req,env);
      const args={target_booking:null,target_membership:id,new_days:days,change_scope:'next',effective_on:null,preview_only:true,allow_overbooking:false};
      const check=await query('rpc/training_change_days',args);
      if(check.warnings?.length)throw new WixError(409,'Überbuchungswarnung: Bitte unter Auslastung & MEMBER die betroffenen Termine prüfen und die Änderung dort bestätigen.');
      return res.status(200).json(await query('rpc/training_change_days',{...args,preview_only:false}));
    }
    if (action === 'correction' || action === 'payment') {
      let payload;
      if (action === 'correction') {
        payload={site_id:env.WIX_SITE_ID,order_id:id,wix_period_start:berlinDate(req.body.wixPeriodStart),service_start:berlinDate(req.body.start),service_end:berlinDate(req.body.end),
          days:req.body.days ? normalizeDays(req.body.days,req.body.packageType) : null,reason:String(req.body.reason??'').trim()};
      } else {
        const amount=Number(req.body.amount);
        if (!Number.isFinite(amount) || amount<0) throw new WixError(400,'Gültigen Betrag einschließlich Gutschein angeben.');
        payload={site_id:env.WIX_SITE_ID,order_id:id,period_start:berlinDate(req.body.start),amount,status:req.body.status,reference:String(req.body.reference??'').trim()};
      }
      return res.status(200).json(await dbRequest(env,'rpc/wix_record_plan_correction',{action_name:action,payload,actor}));
    }
    if (action === 'verify-plan') {
      const {plan} = await wixRequest(env,`/pricing-plans/v3/plans/${id}`);
      if (plan?.id !== id) throw new WixError(409,'Wix-Preisplan stimmt nicht überein.');
      let formId=plan.formId??null,form=null,formMessage='';
      try {
        if(!formId){const legacy=await wixRequest(env,`/pricing-plans/v2/plans/${id}`);formId=legacy.plan?.formId??null;}
        if(formId&&validId(formId)){const response=await wixRequest(env,`/form-schema-service/v4/forms/${formId}`);if(response.form?.id!==formId)throw new WixError(409,'Wix-Formular stimmt nicht überein.');form=response.form;}
      }catch(error){formMessage=error.message;}
      return res.status(200).json({id:plan.id,name:plan.name,plan,formId,form,formMessage});
    }
    if (!['preview','process'].includes(action)) throw new WixError(400,'Unbekannte Aktion.');
    return res.status(200).json(await processPermanentOrder(env,id,{preview:action === 'preview'}));
  } catch (error) { return wixRespondError(res,error instanceof PlanReview ? new WixError(400,error.message) : error); }
}
