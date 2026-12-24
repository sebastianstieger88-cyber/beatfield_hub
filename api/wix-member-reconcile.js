import {wixSettings,requireAdmin,webhookAuthorized,wixRespondError} from '../lib/wix-server.js';
import {reconcilePendingMemberPayments} from '../lib/member-payment-worker.js';
import {reconcileImportJobs} from '../lib/wix-import-worker.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return res.status(405).end();}
  try{
    const env=wixSettings();
    if(!webhookAuthorized({headers:req.headers,body:{}},env))await requireAdmin(req,env);
    const [payments,imports]=await Promise.all([reconcilePendingMemberPayments(env),reconcileImportJobs(env)]);
    return res.status(200).json({payments,imports});
  }catch(error){return wixRespondError(res,error);}
}
