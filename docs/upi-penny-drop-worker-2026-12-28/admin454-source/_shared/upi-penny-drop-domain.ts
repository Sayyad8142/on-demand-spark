// STAGED ONLY: independent Cashfree UPI Penny Drop, never a payout or RPD intent.
import { z } from 'npm:zod@4';
import { type Bank, encryptBank, bankFingerprint } from './rpd-domain.ts';
export const UPD_PROVIDER = 'cashfree_upi_penny_drop_sandbox';
export const CONSENT_VERSION = 'cashfree-upd-consent-v1';
export const PURPOSE = 'Verify my bank account for Didi Now worker onboarding using Cashfree UPI Penny Drop';
export const inputSchema = z.discriminatedUnion('action', [
 z.object({action:z.literal('current')}).strict(),
 z.object({action:z.literal('create'),request_id:z.uuid(),vpa:z.string().min(3).max(100).regex(/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/),consent:z.literal(true),consent_version:z.literal(CONSENT_VERSION),consented_at:z.iso.datetime({offset:true})}).strict(),
 z.object({action:z.literal('status'),session_id:z.uuid()}).strict(),
 z.object({action:z.literal('confirm'),session_id:z.uuid(),confirm:z.literal(true)}).strict(),
]);
const responseSchema=z.object({
 verification_id:z.string(),reference_id:z.number().int().nonnegative().safe(),
 merchant_user_id:z.string().nullable().optional(),vpa:z.string(),
 status:z.enum(['VALID','INVALID','ACCOUNT_BLOCKED']),
 bank_account:z.string().regex(/^\d{9,18}$/).nullable().optional(),
 ifsc:z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/).nullable().optional(),
 name_at_bank:z.string().trim().min(2).max(100).nullable().optional(),
 utr:z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).nullable().optional(),
 name_match_score:z.string().regex(/^\d{1,3}(\.\d+)?$/).nullable().optional(),
 name_match_result:z.string().max(50).nullable().optional(),
 ifsc_details:z.object({bank:z.string().trim().min(2).max(100)}).nullable().optional(),
});
export function result(value:unknown,reference:string,vpa:string,merchant:string,name:string){
 const p=responseSchema.safeParse(value);if(!p.success)throw Error('provider_response_invalid');const b=p.data;
 if(b.verification_id!==reference||b.vpa.toLowerCase()!==vpa.toLowerCase()||b.merchant_user_id!=null&&b.merchant_user_id!==merchant)throw Error('provider_binding_mismatch');
 if(b.status!=='VALID')return {status:b.status,reference_id:b.reference_id,bank:null,utr:b.utr??null,name_match_result:b.name_match_result??null,name_match_score:b.name_match_score??null,review:true};
 if(!b.bank_account||!b.ifsc||!b.name_at_bank||!b.ifsc_details?.bank||!b.utr)throw Error('provider_response_incomplete');
 const score=b.name_match_score==null?null:Number(b.name_match_score);if(score!==null&&(score<0||score>100))throw Error('provider_response_invalid');
 const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
 const review=b.name_match_result!=='MATCH'||!normalize(name)||normalize(name)!==normalize(b.name_at_bank);
 const bank:Bank={account_number:b.bank_account,ifsc:b.ifsc,holder_name:b.name_at_bank,bank_name:b.ifsc_details.bank,account_status:'active'};
 return {status:b.status,reference_id:b.reference_id,bank,utr:b.utr,name_match_result:b.name_match_result??null,name_match_score:b.name_match_score??null,review};
}
export async function encryptedEvidence(r:ReturnType<typeof result>,session:string,worker:string,key:string,fingerprintKey:string){
 if(!r.bank)return {status:r.status,reference_id:String(r.reference_id),review:true,utr:r.utr,name_match_result:r.name_match_result,name_match_score:r.name_match_score};
 return {status:r.status,reference_id:String(r.reference_id),review:r.review,utr:r.utr,name_match_result:r.name_match_result,name_match_score:r.name_match_score,
 ciphertext:await encryptBank(r.bank,session,worker,key,'v1'),key_version:'v1',fingerprint:await bankFingerprint(r.bank,fingerprintKey),last4:r.bank.account_number.slice(-4),ifsc:r.bank.ifsc,holder_name:r.bank.holder_name,bank_name:r.bank.bank_name};
}
