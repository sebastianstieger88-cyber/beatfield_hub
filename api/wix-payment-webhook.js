import {receiveOnlyPayment} from '../lib/receive-only-payment.js';
import publicKey from '../lib/payment-capture-key.js';
import {wixRespondError,WixError} from '../lib/wix-server.js';
import {applyReleasePolicy} from '../lib/release-policy.js';
import {memberProcessingEnabled,receiveMemberPayment,runMemberPaymentCycle} from '../lib/member-payment-pipeline.js';
import {waitUntil} from '@vercel/functions';
export const config={api:{bodyParser:false}};
export function createPaymentWebhookHandler({getEnv=()=>process.env,capture=receiveOnlyPayment,receive=receiveMemberPayment,run=runMemberPaymentCycle,schedule=waitUntil}={}){
 return async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
  try {
    let raw='';for await(const chunk of req){raw+=chunk.toString('utf8');if(Buffer.byteLength(raw)>131072)throw new WixError(413,'Zahlungsereignis zu groß.');}
    const env=applyReleasePolicy(getEnv());
    let result;
    if(memberProcessingEnabled(env)){
      result=await receive(raw,env);
      if(result.status==='queued')schedule(run(env).catch(()=>console.warn('member-payment: durable retry pending')));
    }else{
      // Existing bounded diagnostic capture remains unchanged while release is off.
      result=await capture(raw,{publicKey,env});
    }
    return res.status(200).json(result);
  }catch(error){return wixRespondError(res,error);}
 };
}
export default createPaymentWebhookHandler();
