import {receiveOnlyPayment} from '../lib/receive-only-payment.js';
import publicKey from '../lib/payment-capture-key.js';
import {wixRespondError,WixError} from '../lib/wix-server.js';
export const config={api:{bodyParser:false}};
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
  try {
    let raw='';for await(const chunk of req){raw+=chunk.toString('utf8');if(Buffer.byteLength(raw)>131072)throw new WixError(413,'Zahlungsereignis zu groß.');}
    // Capture only. No queue, payment resolution or participation worker.
    const result=await receiveOnlyPayment(raw,{publicKey,env:process.env});
    return res.status(200).json(result);
  }catch(error){return wixRespondError(res,error);}
}
