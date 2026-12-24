import {wixSettings,dbRequest,WixError,wixRespondError} from '../lib/wix-server.js';
import {verifyPaymentWebhook} from '../lib/wix-member-payments.js';
import {PlanReview} from '../lib/permanent-plans.js';
import {waitUntil} from '@vercel/functions';
import {reconcilePendingMemberPayments} from '../lib/member-payment-worker.js';
export const config={api:{bodyParser:false}};
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
  try {
    const env=wixSettings();
    if(env.WIX_MEMBER_PAYMENTS_ENABLED!=='true')throw new WixError(503,'Automatischer MEMBER-Zahlungsabgleich ist noch nicht freigegeben.');
    let raw='';for await(const chunk of req){raw+=chunk.toString('utf8');if(Buffer.byteLength(raw)>131072)throw new WixError(413,'Zahlungsereignis zu groß.');}
    const payment=await verifyPaymentWebhook(raw,env);
    if(payment.ignored)return res.status(200).json({status:'ignored',message:payment.message});
    // Acknowledge only after durable insertion; a separate worker may retry even
    // if Wix no longer retries this delivery. No customer names or token stored.
    const result=await dbRequest(env,'rpc/wix_receive_member_payment',{payment});
    waitUntil(reconcilePendingMemberPayments(env).catch(()=>{console.warn('member-payment: durable reconciliation will retry');}));
    return res.status(200).json(result);
  }catch(error){return wixRespondError(res,error instanceof PlanReview?new WixError(422,error.message):error);}
}
