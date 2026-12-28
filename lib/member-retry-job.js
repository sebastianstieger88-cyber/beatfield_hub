import {timingSafeEqual} from 'node:crypto';
import {WixError} from './wix-server.js';
import {runMemberPaymentCycle} from './member-payment-pipeline.js';

export function memberCronAuthorized(req,env){
 const secret=env.MEMBER_CRON_SECRET,value=req.headers?.authorization;
 if(typeof secret!=='string'||secret.length<32||typeof value!=='string')return false;
 const a=Buffer.from(value),b=Buffer.from(`Bearer ${secret}`);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export async function runMemberRetryJob(req,env,options){
 if(!memberCronAuthorized(req,env))throw new WixError(401,'Wiederholungsjob nicht autorisiert.');
 return runMemberPaymentCycle(env,options);
}

