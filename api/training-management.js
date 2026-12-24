import {WixError,wixRespondError,validId} from '../lib/wix-server.js';
import {staffSession,allRows} from '../lib/training-data.js';
import {normalizeDays,berlinDate,PlanReview} from '../lib/permanent-plans.js';
import {sessionCapacity,seasonAvailability} from '../lib/season-capacity.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return res.status(405).end();}
  try{
    const env=process.env;
    if(!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY)throw new WixError(503,'Supabase-Verbindung fehlt.');
    const {query}=await staffSession(req,env);
    if(req.method==='GET'){
      const tables={locations:'training_locations',courses:'courses',seasons:'seasons',memberships:'wix_memberships',entitlements:'wix_period_entitlements',reservations:'member_season_reservations',windows:'booking_day_windows',blocks:'booking_access_blocks',links:'season_locations'};
      return res.status(200).json(Object.fromEntries(await Promise.all(Object.entries(tables).map(async([key,table])=>[key,await allRows(query,`${table}?order=${table==='season_locations'?'season_id':'id'}`)]))));
    }
    if(JSON.stringify(req.body??{}).length>4096)throw new WixError(413,'Anfrage zu groß.');
    if(req.body?.action==='change-days'){
      const {scope,id,packageType,days,effectiveOn,preview,allowOverbooking}=req.body;
      if(!validId(id))throw new WixError(400,'Buchung oder Mitgliedschaft auswählen.');
      return res.status(200).json(await query('rpc/training_change_days',{target_booking:scope==='season'?id:null,target_membership:scope==='next'?id:null,
        new_days:normalizeDays(days,packageType),change_scope:scope,effective_on:effectiveOn?berlinDate(effectiveOn):null,preview_only:preview!==false,allow_overbooking:allowOverbooking===true}));
    }
    if(req.body?.action==='capacity'){
      const {seasonId,locationId}=req.body;
      if(!validId(seasonId)||!validId(locationId))throw new WixError(400,'Standort und Season auswählen.');
      const resources={courses:'courses?order=id',locations:'training_locations?order=id',bookings:'season_bookings?order=id',participants:'participants?order=id',sessions:`attendance_sessions?season_id=eq.${seasonId}&order=id`,trials:'trial_requests?order=id',dropins:'drop_in_bookings?order=id',reservations:`member_season_reservations?season_id=eq.${seasonId}&order=id`,entitlements:'wix_period_entitlements?order=id',beatOuts:'beat_out_entries?order=id',exclusions:'session_exclusions?order=id',overrides:'session_overrides?order=id',windows:'booking_day_windows?order=id',blocks:'booking_access_blocks?order=id'};
      const data=Object.fromEntries(await Promise.all(Object.entries(resources).map(async([key,resource])=>[key,await allRows(query,resource)])));
      if(!data.locations.some(l=>l.id===locationId))throw new WixError(403,'Kein Zugriff auf diesen Standort.');
      const rows=data.sessions.filter(s=>data.courses.some(c=>c.id===s.course_id&&c.location_id===locationId)).map(s=>sessionCapacity(s,data));
      return res.status(200).json({rows,summary:seasonAvailability(rows)});
    }
    throw new WixError(400,'Unbekannte Trainingsaktion.');
  }catch(error){return wixRespondError(res,error instanceof PlanReview?new WixError(400,error.message):error);}
}
