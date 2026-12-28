import { z } from 'npm:zod@4';
import { rpc,env } from './rpd-runtime.ts';
import { CF_PROVIDER,cashfreeBinding,cashfreeIntents,cashfreeExpiry } from './cashfree-rpd-domain.ts';
import { cashfreeRequest,fixieProxy } from './cashfree-rpd-provider.ts';
import { cashfreeConfig,cashfreeActor,cashfreeOwn,cashfreeRefresh } from './cashfree-rpd-runtime.ts';
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('current'),provider:z.literal(CF_PROVIDER)}).strict(),
 z.object({action:z.literal('create'),provider:z.literal(CF_PROVIDER),request_id:z.uuid(),consent_version:z.literal('rpd-consent-v1'),consent:z.literal(true)}).strict(),
 z.object({action:z.enum(['status','confirm']),provider:z.literal(CF_PROVIDER),session_id:z.uuid(),confirm:z.literal(true).optional()}).strict(),
]);
export async function cashfreeHandler(db:any,actor:string,value:unknown){
 const parsed=schema.safeParse(value);if(!parsed.success)throw new Error('invalid_request');const b=parsed.data;
 const config=cashfreeConfig();
 // Reuse the exact OTP-authenticated onboarding policy; never allow arbitrary worker IDs or all-worker activation.
 if(!cashfreeActor(actor)||await rpc(db,'rpd_onboarding_authorize',{p_actor:actor})!==true)throw new Error('cashfree_sandbox_disabled');
 let configured=config.enabled&&!!config.clientId&&!!config.clientSecret&&!!env('RPD_BANK_ENCRYPTION_KEY_V1')&&!!env('RPD_BANK_FINGERPRINT_KEY');
 try{fixieProxy(config.proxyUrl);}catch{configured=false;}
 if(b.action==='current'){
  const current=await rpc(db,'rpd_current',{p_actor:actor});
  if(current.session_id&&current.provider!==CF_PROVIDER)throw new Error('provider_binding_mismatch');
  let ready=false;if(configured)try{ready=await rpc(db,'rpd_cashfree_capability',{p_actor:actor})===true;}catch{/* missing dependency fails closed */}
  return {...current,verification_ready:ready,verification_contract:'rpd-onboarding-ready-v1',provider:CF_PROVIDER,sandbox:true};
 }
 if(!configured)throw new Error('cashfree_configuration_missing');
 if(b.action==='create'){
  const session=await rpc(db,'rpd_cashfree_reserve',{p_actor:actor,p_request:b.request_id,p_consent:b.consent_version});
  const claim=await rpc(db,'rpd_cashfree_claim_creation',{p_actor:actor,p_session:session.session_id,p_intent_seconds:600});
  if(claim.claimed){try{
   const record=await rpc(db,'rpd_provider_record',{p_session:session.session_id});if(record.provider!==CF_PROVIDER)throw new Error('provider_binding_mismatch');
   const response=await cashfreeRequest(config,'POST',claim.reference_id,record.worker_name);
   const provider=cashfreeBinding(response,claim.reference_id);
   await rpc(db,'rpd_cashfree_record_creation',{p_session:session.session_id,p_provider:provider,p_reference:claim.reference_id,p_intents:cashfreeIntents(response),p_expires:cashfreeExpiry(response)});
  }catch{await rpc(db,'rpd_unknown',{p_session:session.session_id});}}
  return {...await cashfreeOwn(db,actor,session.session_id),sandbox:true};
 }
 await cashfreeOwn(db,actor,b.session_id); // Ownership BEFORE any provider request or secret use.
 if(b.action==='status'){await cashfreeRefresh(db,b.session_id);return {...await cashfreeOwn(db,actor,b.session_id),sandbox:true};}
 if(b.confirm!==true)throw new Error('confirmation_required');
 const confirmed=await rpc(db,'rpd_confirm',{p_actor:actor,p_session:b.session_id,p_confirm:true});
 // Sandbox confirmation is usable for interface testing, never real master/registration/beneficiary writes.
 return {...confirmed,sandbox:true,bank_application_pending_registration:false,sandbox_bank_not_registrable:true};
}
