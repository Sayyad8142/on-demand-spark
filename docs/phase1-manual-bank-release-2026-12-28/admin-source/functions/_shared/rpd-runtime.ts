import { createClient } from 'npm:@supabase/supabase-js@2';
import { Bank, bankFingerprint, encryptBank, validationResult } from './rpd-domain.ts';
import { providerRequest } from './rpd-provider.ts';
export const env=(key:string)=>Deno.env.get(key)??'';
export function server() {
 const url=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY');if(!url||!key)throw new Error('backend_configuration_missing');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
export function providerConfig(){return {keyId:env('RAZORPAYX_KEY_ID'),keySecret:env('RAZORPAYX_KEY_SECRET'),sourceAccount:env('RPD_SOURCE_ACCOUNT_NUMBER'),enabled:env('RPD_EXECUTION')==='approved'};}
export async function rpc(db:any,name:string,args:Record<string,unknown>){const r=await db.rpc(name,args);if(r.error)throw new Error(r.error.message);return r.data;}
export async function ingest(db:any,id:string,value:any){
 const record=await rpc(db,'rpd_provider_record',{p_session:id});if(!record)throw new Error('not_found');
 if(record.provider_id && value.id!==record.provider_id)throw new Error('provider_binding_mismatch');
 // GET schemas may omit reference_id. Existing provider ID is then the required binding.
 const reference=value.reference_id??value.notes?.didi_rpd_reference??(record.provider_id===value.id?record.reference_id:null);
 if(reference!==record.reference_id)throw new Error('provider_binding_mismatch');
 const result=validationResult(value);let evidence:any={...result,utr:value.utr};
 if(result.outcome==='valid'){
  const bank:Bank=result.bank,version='v1';
  // Legacy master comparison is server-only. This does not create/link a beneficiary.
  const shared=await db.from('workers').select('id').eq('bank_account_number',bank.account_number).eq('ifsc_code',bank.ifsc).neq('id',record.worker_id).limit(1);
  if(shared.error)throw new Error('shared_bank_check_unavailable');
  evidence={outcome:'valid',utr:value.utr,last4:bank.account_number.slice(-4),ifsc:bank.ifsc,bank_name:bank.bank_name,holder_name:bank.holder_name,account_status:bank.account_status,
   ciphertext:await encryptBank(bank,id,record.worker_id,env('RPD_BANK_ENCRYPTION_KEY_V1'),version),key_version:version,
   fingerprint:await bankFingerprint(bank,env('RPD_BANK_FINGERPRINT_KEY')),shared:shared.data.length>0};
 }
 await rpc(db,'rpd_ingest',{p_session:id,p_provider:value.id,p_reference:reference,p_result:evidence});
}
export async function refresh(db:any,id:string){const r=await rpc(db,'rpd_provider_record',{p_session:id});if(!r?.provider_id)return;
 const value=await providerRequest(providerConfig(),'GET',r.provider_id);await ingest(db,id,value);}
