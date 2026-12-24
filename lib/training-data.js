import {requestJson,WixError} from './wix-server.js';
export async function staffSession(req,env,fetcher=fetch){
  const token=req.headers.authorization;
  if(typeof token!=='string'||!token.startsWith('Bearer ')||token.length>16000)throw new WixError(401,'Bitte anmelden.');
  const user=await requestJson(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:token}},'Anmeldung',fetcher);
  const query=(resource,body)=>requestJson(`${env.SUPABASE_URL}/rest/v1/${resource}`,{method:body===undefined?'GET':'POST',headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})},'Trainingsverwaltung',fetcher);
  const profiles=await query(`profiles?user_id=eq.${user.id}&select=role`);
  if(!['admin','trainer'].includes(profiles[0]?.role))throw new WixError(403,'Trainingsverwaltung ist nur für Admins und Trainer freigegeben.');
  return {query,userId:user.id,role:profiles[0].role};
}
export async function allRows(query,resource){
  const rows=[];for(let offset=0;offset<100000;offset+=500){const part=await query(`${resource}${resource.includes('?')?'&':'?'}limit=500&offset=${offset}`);if(!Array.isArray(part))throw new WixError(502,'Datenliste ist ungültig.');rows.push(...part);if(part.length<500)return rows;}
  throw new WixError(409,'Zu viele Datensätze; Filter bitte eingrenzen.');
}
