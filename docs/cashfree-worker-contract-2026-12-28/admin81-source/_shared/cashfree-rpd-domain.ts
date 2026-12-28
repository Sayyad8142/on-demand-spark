import { Bank, safeIntents } from './rpd-domain.ts';
export const CF_PROVIDER = 'cashfree_secure_id_sandbox';
export const CF_EVENTS = ['RPD_BANK_ACCOUNT_VERIFICATION_SUCCESS','RPD_BANK_ACCOUNT_VERIFICATION_EXPIRED','RPD_BANK_ACCOUNT_VERIFICATION_FAILURE'] as const;
export function cashfreeBinding(value: any, reference: string, providerId?: string | null) {
 const ref=String(value?.ref_id??'');
 if(value?.verification_id!==reference||!/^\d{1,20}$/.test(ref)||(providerId&&providerId!==`cf_test_${ref}`))throw new Error('provider_binding_mismatch');
 return `cf_test_${ref}`;
}
export function cashfreeIntents(value: any) {
 const intents=safeIntents({intent_url:value.upi_link,gpay_url:value.gpay,bhim_url:value.bhim,paytm_url:value.paytm,phonepe_url:value.phonepe,encoded_qr_code:value.qr_code});
 // Browser fallback is sandbox-only and provider-owned; never accept redirect URLs from callers.
 if(typeof value.url==='string'&&value.url.length<4096){try{const url=new URL(value.url);if(url.origin==='https://verification-test.cashfree.com'&&!url.username&&!url.password)intents.web_url=url.href;}catch{/* no arbitrary URL */}}
 return intents;
}
export function cashfreeResult(value:any): {outcome:'pending'|'failed'|'invalid'}|{outcome:'valid';bank:Bank} {
 if(['FAILURE','EXPIRED'].includes(value?.status))return {outcome:'failed'};
 if(value?.status==='CREATED')return {outcome:'pending'};
 if(value?.status!=='SUCCESS')throw new Error('unsupported_provider_status');
 const account=value.bank_account,ifsc=value.ifsc,holder=value.name_at_bank;
 if(typeof account!=='string'||!/^\d{9,18}$/.test(account)||typeof ifsc!=='string'||!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)||typeof holder!=='string'||holder.trim().length<2||holder.length>100||!['SAVINGS','CURRENT'].includes(value.account_type))return {outcome:'invalid'};
 // Cashfree does not document a bank_name in this response. Do not invent a provider-confirmed name.
 return {outcome:'valid',bank:{account_number:account,ifsc,holder_name:holder.trim(),bank_name:`IFSC ${ifsc.slice(0,4)}`,account_status:'active'}};
}
export function cashfreeRefund(value:any) {
 // TRANSFER_INITIATED/PENDING/FAILED and elapsed 48 hours do not establish refund completion.
 return value?.reversal_status==='TRANSFER_SUCCESS'?'confirmed_refunded':'unknown';
}
export function cashfreeExpiry(value:any):string|null {
 const v=value?.valid_upto;
 // Ambiguous timezone is never interpreted using the viewer/server locale. Original 600s claim remains the cap.
 if(typeof v!=='string'||!/(Z|[+-]\d\d:\d\d)$/.test(v)||!Number.isFinite(Date.parse(v)))return null;
 return new Date(v).toISOString();
}
async function verify(message:string,signature:string|null,secret:string) {
 if(!signature||!secret||!/^[A-Za-z0-9+/]{43}=$/.test(signature))return false;
 try{const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);return await crypto.subtle.verify('HMAC',key,Uint8Array.from(atob(signature),c=>c.charCodeAt(0)),new TextEncoder().encode(message));}catch{return false;}
}
export async function cashfreeSignature(raw:string,headers:Headers,secret:string,now=Date.now()) {
 // When header signing is present, invalid/incomplete headers must never downgrade to body signing.
 if(headers.has('x-webhook-signature')||headers.has('x-webhook-timestamp')){
  const ts=headers.get('x-webhook-timestamp')??'';
  if(!/^\d{10}(\d{3})?$/.test(ts))return false;
  const millis=Number(ts)*(ts.length===10?1000:1);
  if(Math.abs(now-millis)>300000)return false;
  return verify(ts+raw,headers.get('x-webhook-signature'),secret);
 }
 // Documented RPD v1 signs sorted scalar data values, NOT event_type. Use signed status and re-fetch.
 try{const body=JSON.parse(raw),data=body.data;if(!data||typeof data!=='object'||Array.isArray(data))return false;
  const values=Object.keys(data).sort().map(k=>data[k]);if(values.some(v=>typeof v!=='string'&&typeof v!=='number'||typeof v==='number'&&!Number.isSafeInteger(v)))return false;
  return verify(values.map(String).join(''),body.signature,secret);
 }catch{return false;}
}
