// Bounded diagnostic receiver. No payment resolver, queue or enrollment worker.
import {importSPKI,jwtVerify} from 'jose';
import {WixError,dbRequest} from './wix-server.js';
export const captureTarget={
  siteId:'80cb1b80-5d9e-4b21-9244-92874f17eec8',
  instanceId:'351d50eb-7e14-4f32-9d9d-978a69566311',
  orderId:'bb82bbc4-8265-4eaa-9e6d-64c395eb5f60',
  cashierOrderId:'2c85ea6b-6226-4c11-8388-3602d506bf06',
  transactionId:'a829693c-e10e-40d1-84f2-66b18cbdce4b',
  expiresAt:'2026-12-30T12:00:00Z',
};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export async function receiveOnlyPayment(raw,{publicKey,env,target=captureTarget,now=Date.now(),persist=body=>dbRequest(env,'rpc/wix_capture_payment_only',{incoming:body})}){
  if(now>=Date.parse(target.expiresAt))throw new WixError(503,'Isoliertes Empfangsfenster ist geschlossen.');
  if(typeof raw!=='string'||Buffer.byteLength(raw)>131072)throw new WixError(413,'Zahlungsereignis zu groß.');
  let payload;
  try{const key=await importSPKI(publicKey,'RS256');({payload}=await jwtVerify(raw.trim(),key,{algorithms:['RS256'],clockTolerance:30}));}
  catch{throw new WixError(401,'Wix-Signatur ungültig.');}
  const parse=v=>typeof v==='string'?JSON.parse(v):v;
  let envelope,event;
  try{envelope=parse(payload.data);event=parse(envelope?.data);}catch{throw new WixError(400,'Ungültige Wix-Hülle.');}
  if(envelope?.instanceId!==target.instanceId||envelope?.eventType!=='com.wix.payment.api.pay.v3.PaymentEvent')throw new WixError(401,'Andere Wix-Installation.');
  const field={TRANSACTION_CREATED:'transactionCreatedEvent',TRANSACTION_UPDATED:'transactionUpdatedEvent',TRANSACTION_STATUS_CHANGED:'transactionStatusChangedEvent'}[event?.eventType];
  const body=event?.[field],order=body?.order,t=body?.transaction;
  if(event?.wixAppId!=='1380b703-ce81-ff05-f115-39571d94dfcd'||order?.wixAppOrderId!==target.orderId||order?.id!==target.cashierOrderId||t?.id!==target.transactionId)
    throw new WixError(503,'Dieses Ereignis gehört nicht zum isolierten Testkauf.');
  if(!uuid(event.id)||typeof event.eventTime!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(event.eventTime)||!Number.isFinite(Date.parse(event.eventTime))||Date.parse(event.eventTime)>now+30000
    ||!['APPROVED','PENDING','DECLINED','CANCELED','VOIDED','REFUNDED','PARTIALLY_REFUNDED','AUTHORIZED','INITIALIZED','IN_PROCESS'].includes(t.status)
    ||t.amount?.currency!=='EUR'||typeof t.amount.amount!=='number'||!Number.isFinite(t.amount.amount)||t.amount.amount<0||t.amount.amount>1e8||Math.abs(t.amount.amount*100-Math.round(t.amount.amount*100))>1e-5||order.test===true||t.sandbox===true)
    throw new WixError(422,'Zahlungsdaten benötigen Prüfung.');
  const row={site_id:target.siteId,instance_id:target.instanceId,event_id:event.id,event_time:new Date(event.eventTime).toISOString(),event_type:event.eventType,
    ecommerce_order_id:target.orderId,cashier_order_id:target.cashierOrderId,transaction_id:target.transactionId,status:t.status,amount:t.amount.amount,currency:'EUR'};
  const result=await persist(row);
  if(!['captured-isolated','duplicate'].includes(result?.status))throw new WixError(503,'Isolierte Speicherung nicht bestätigt.');
  return {status:result.status,productionAutomation:false};
}
