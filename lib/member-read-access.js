import {requestJson,validId,WixError} from './wix-server.js';

const appId='46acb7b2-ce67-4b07-8cb9-7b942ea56074';
const instanceId='351d50eb-7e14-4f32-9d9d-978a69566311';
const siteId='80cb1b80-5d9e-4b21-9244-92874f17eec8';
const id='[a-f0-9-]{36}';
const readPath=new RegExp(`^/ecom/(?:v1/orders/${id}|v1/payments/orders/${id}|subscription-contracts/v1/subscription-contracts/${id})$`,'i');

// App OAuth is used only for the three read operations needed by the manual
// payment preview. The existing Pricing Plans / Forms credential is untouched.
export function memberReadFetcher(env,fetcher=fetch){
 if(!env.WIX_MEMBER_READ_APP_SECRET)return fetcher;
 if(env.WIX_SITE_ID!==siteId||env.WIX_MEMBER_READ_INSTANCE_ID!==instanceId||!validId(env.WIX_MEMBER_READ_INSTANCE_ID))
  throw new WixError(503,'MEMBER-Lesezugang gehört nicht zur freigegebenen Wix-Installation.');
 let tokenPromise;
 return async(url,options={})=>{
  const target=new URL(url);
  if(target.origin!=='https://www.wixapis.com'||!target.pathname.startsWith('/ecom/'))return fetcher(url,options);
  const searchRead=target.pathname==='/ecom/v1/orders/search'&&options.method==='POST';
  if(target.search||(!searchRead&&(!readPath.test(target.pathname)||options.method!=='GET'||options.body!==undefined)))
   throw new WixError(403,'MEMBER-App-Zugang ist nur für die freigegebenen Leseabrufe vorgesehen.');
  tokenPromise??=requestJson('https://www.wixapis.com/oauth2/token',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({grant_type:'client_credentials',client_id:appId,client_secret:env.WIX_MEMBER_READ_APP_SECRET,instance_id:instanceId}),
  },'Wix-App-Anmeldung',fetcher).then(result=>{
   if(typeof result?.access_token!=='string'||result.access_token.length<20)throw new WixError(502,'Wix-App-Anmeldung hat keinen gültigen Zugang geliefert.');
   return result.access_token;
  });
  const token=await tokenPromise;
  const headers=new Headers(options.headers);
  headers.set('Authorization',token);headers.delete('wix-site-id');
  return fetcher(url,{...options,headers});
 };
}
