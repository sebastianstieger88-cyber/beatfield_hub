import {dbRequest,importWix} from './wix-server.js';
export async function reconcileImportJobs(env,{fetcher=fetch}={}){
  if(env.WIX_PERMANENT_PLANS_ENABLED!=='true'||env.WIX_FLEX_IMPORTS_ENABLED==='false')return {disabled:true,processed:0};
  const jobs=await dbRequest(env,'rpc/wix_claim_import_jobs',{batch_size:3,source_site:env.WIX_SITE_ID},fetcher);
  const outcomes=await Promise.all(jobs.map(async job=>{
    let status='pending',message='Abruf fehlgeschlagen; automatische Wiederholung.';
    try{const result=await importWix(env,job.kind,job.external_id,fetcher);status=['imported','ignored','canceled'].includes(result.status)?'processed':result.status==='review'?'review':'pending';message=result.message??'';}catch{}
    await dbRequest(env,'rpc/wix_finish_import_job',{job,result_status:status,result_message:message},fetcher);
    return {id:job.external_id,status};
  }));
  return {processed:outcomes.length,outcomes};
}
