import {wixSettings,requireAdmin,webhookAuthorized,wixRespondError} from '../lib/wix-server.js';
import {runMemberPaymentCycle} from '../lib/member-payment-pipeline.js';
import {memberCronAuthorized,runMemberRetryJob} from '../lib/member-retry-job.js';
import {reconcileImportJobs} from '../lib/wix-import-worker.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return res.status(405).end();}
  try{
    const env=wixSettings();
    // Separate scheduler credential; each import model still obeys its release gate.
    if(memberCronAuthorized(req,env)){
      const payments=await runMemberRetryJob(req,env);
      const imports=env.WIX_FLEX_IMPORTS_ENABLED==='true'?await reconcileImportJobs(env):{disabled:true,processed:0};
      return res.status(200).json({payments,imports});
    }
    if(!webhookAuthorized({headers:req.headers,body:{}},env))await requireAdmin(req,env);
    const [payments,imports]=await Promise.all([runMemberPaymentCycle(env),reconcileImportJobs(env)]);
    return res.status(200).json({payments,imports});
  }catch(error){return wixRespondError(res,error);}
}
