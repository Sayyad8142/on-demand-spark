import { env,rpc } from './rpd-runtime.ts';
import { encryptBank,bankFingerprint } from './rpd-domain.ts';
import { CF_PROVIDER,cashfreeBinding,cashfreeResult,cashfreeRefund } from './cashfree-rpd-domain.ts';
import { cashfreeRequest } from './cashfree-rpd-provider.ts';
export function cashfreeConfig(){return {proxyUrl:env('FIXIE_URL'),clientId:env('CASHFREE_SECURE_ID_TEST_CLIENT_ID'),clientSecret:env('CASHFREE_SECURE_ID_TEST_CLIENT_SECRET'),enabled:env('CASHFREE_SECURE_ID_SANDBOX')==='approved_sandbox'};}
export function cashfreeActor(actor:string){return !!actor&&env('CASHFREE_SECURE_ID_SANDBOX_ACTOR_ID')===actor;}
export async function cashfreeOwn(db:any,actor:string,id:string){const own=await rpc(db,'rpd_get',{p_actor:actor,p_session:id});if(own.provider!==CF_PROVIDER)throw new Error('provider_binding_mismatch');return own;}
export async function cashfreeIngest(db:any,id:string,value:any){
 const record=await rpc(db,'rpd_provider_record',{p_session:id});
 if(record?.provider!==CF_PROVIDER)throw new Error('provider_binding_mismatch');
 const provider=cashfreeBinding(value,record.reference_id,record.provider_id),result=cashfreeResult(value);
 if(!record.provider_id)await rpc(db,'rpd_cashfree_record_creation',{p_session:id,p_provider:provider,p_reference:record.reference_id,p_intents:{},p_expires:null});
 let evidence:any={outcome:result.outcome,utr:value.utr};
 if(result.outcome==='valid'){
  const bank=result.bank,shared=await db.from('workers').select('id').eq('bank_account_number',bank.account_number).eq('ifsc_code',bank.ifsc).neq('id',record.worker_id).limit(1);
  if(shared.error)throw new Error('shared_bank_check_unavailable');
  evidence={...evidence,last4:bank.account_number.slice(-4),ifsc:bank.ifsc,bank_name:bank.bank_name,holder_name:bank.holder_name,account_status:bank.account_status,key_version:'v1',ciphertext:await encryptBank(bank,id,record.worker_id,env('RPD_BANK_ENCRYPTION_KEY_V1'),'v1'),fingerprint:await bankFingerprint(bank,env('RPD_BANK_FINGERPRINT_KEY')),shared:shared.data.length>0};
 }
 await rpc(db,'rpd_ingest',{p_session:id,p_provider:provider,p_reference:record.reference_id,p_result:evidence});
 await rpc(db,'rpd_cashfree_observation',{p_session:id,p_provider:provider,p_reference:record.reference_id,p_status:value.status,p_reversal:cashfreeRefund(value)});
}
export async function cashfreeRefresh(db:any,id:string){
 const r=await rpc(db,'rpd_provider_record',{p_session:id});if(r?.provider!==CF_PROVIDER)throw new Error('provider_binding_mismatch');
 const value=await cashfreeRequest(cashfreeConfig(),'GET',r.reference_id);await cashfreeIngest(db,id,value);
}
