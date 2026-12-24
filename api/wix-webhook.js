import {wixSettings,parseWixWebhookBody,webhookAuthorized,webhookAuthDiagnosis,importWix,wixRespondError} from '../lib/wix-server.js';
import {dbRequest,validId,WixError} from '../lib/wix-server.js';
import {waitUntil} from '@vercel/functions';
import {reconcileImportJobs} from '../lib/wix-import-worker.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
  try {
    const env=wixSettings();
    const parsed=parseWixWebhookBody(req.body);
    const incoming={headers:req.headers,body:parsed.body};
    if(!webhookAuthorized(incoming,env)) {
      const diagnostic = {...webhookAuthDiagnosis(incoming,env),shape:parsed.shape};
      console.warn('wix-webhook: authentication rejected', diagnostic);
      return res.status(401).json({error:'Nicht autorisiert.',code:diagnostic.code});
    }
    // Only IDs are accepted; customer data and status are read from Wix itself.
    if(env.WIX_PERMANENT_PLANS_ENABLED==='true'){
      if(!['plan','booking'].includes(parsed.body.kind)||!validId(parsed.body.id))throw new WixError(400,'Ungültige Wix-Bestell-ID.');
      await dbRequest(env,'rpc/wix_queue_import',{site:env.WIX_SITE_ID,import_kind:parsed.body.kind,external:parsed.body.id});
      waitUntil(reconcileImportJobs(env).catch(()=>console.warn('wix-import: durable retry pending')));
      return res.status(200).json({status:'queued',message:'Wix-Ereignis gespeichert; Verarbeitung gestartet.'});
    }
    const result=await importWix(env,parsed.body.kind,parsed.body.id);
    return res.status(200).json(result);
  } catch(error){return wixRespondError(res,error);}
}
