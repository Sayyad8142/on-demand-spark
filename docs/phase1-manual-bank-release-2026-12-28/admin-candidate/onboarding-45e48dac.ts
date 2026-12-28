import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@4';
import { env,server,rpc } from '../_shared/rpd-runtime.ts';
import { bankFingerprint,decryptBank,encryptBank,manualBank } from '../_shared/rpd-domain.ts';
const workerBank=z.object({holder:z.string().trim().min(2).max(100),account:z.string().regex(/^\d{9,18}$/),confirmation:z.string().regex(/^\d{9,18}$/),ifsc:z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/),bankName:z.string().trim().min(2).max(60)}).strict().refine(b=>b.account===b.confirmation);
const toBank=(b:z.infer<typeof workerBank>)=>manualBank({account_number:b.account,confirm_account_number:b.confirmation,ifsc:b.ifsc,holder_name:b.holder,bank_name:b.bankName});
// Stable actor-bound candidate: validate/replay and completion refer to exactly the same reviewed details.
async function candidateId(actor:string,bank:ReturnType<typeof toBank>){
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['mandatory-bank-v1',actor,await bankFingerprint(bank,env('RPD_BANK_FINGERPRINT_KEY')),bank.holder_name,bank.bank_name]))));
 digest[6]=(digest[6]&15)|80;digest[8]=(digest[8]&63)|128;
 const h=Array.from(digest.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('prepare'),full_name:z.string().trim().min(2).max(100)}).strict(),
 z.object({action:z.literal('current')}).strict(),
 z.object({action:z.literal('validate_bank'),bank_details:workerBank}).strict(),
 z.object({action:z.literal('save_manual'),request_id:z.uuid(),source:z.enum(['manual','passbook_scan']),account_number:z.string().max(40),confirm_account_number:z.string().max(40),ifsc:z.string().max(20),holder_name:z.string().max(100),bank_name:z.string().max(100)}).strict(),
 z.object({action:z.literal('confirm_manual'),candidate_id:z.uuid(),confirm:z.literal(true)}).strict(),
 z.object({action:z.literal('complete'),service_types:z.array(z.string().trim().min(1).max(100)).min(1).max(20),community:z.string().trim().min(1).max(100),session_id:z.uuid().nullable().optional(),manual_candidate_id:z.uuid().nullable().optional(),bank_details:workerBank.optional()}).strict()
]);
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{...corsHeaders,'Cache-Control':'no-store'}});
export async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:{code:'method_not_allowed'}},405);
 try{
  const bearer=req.headers.get('Authorization')??'';
  if(!/^Bearer\s+\S+$/i.test(bearer))return json({error:{code:'unauthorized'}},401);
  const db=server(),auth=await db.auth.getUser(bearer.replace(/^Bearer\s+/i,''));
  if(auth.error||!auth.data.user)return json({error:{code:'unauthorized'}},401);
  const actor=auth.data.user.id;
  // Isolated testing or separately approved one-account production pilot; never all-worker activation.
  const mode=env('RPD_ONBOARDING'),production=env('SUPABASE_URL').includes('paywwbuqycovjopryele');
  if(!env('SUPABASE_URL')||!(mode==='isolated'&&!production||mode==='controlled_pilot'&&production&&env('RPD_ONBOARDING_ACTOR_ID')===actor))return json({error:{code:'onboarding_disabled'}},503);
  if(await rpc(db,'rpd_onboarding_authorize',{p_actor:actor})!==true)return json({error:{code:'onboarding_disabled'}},503);
  const text=await req.text();if(text.length>8192)return json({error:{code:'invalid_request'}},400);
  let data:unknown;try{data=JSON.parse(text);}catch{return json({error:{code:'invalid_request'}},400);}
  const parsed=schema.safeParse(data);if(!parsed.success)return json({error:{code:'invalid_request'}},400);
  const b=parsed.data;
  if(b.action==='prepare')return json(await rpc(db,'rpd_onboarding_prepare',{p_actor:actor,p_name:b.full_name}));
  if(b.action==='current')return json(await rpc(db,'rpd_onboarding_state',{p_actor:actor}));
  if(b.action==='validate_bank'){
   const bank=toBank(b.bank_details),state=await rpc(db,'rpd_onboarding_state',{p_actor:actor});
   if(state.onboarding_state!=='draft')return json({error:{code:'draft_required'}},409);
   const id=await candidateId(actor,bank);
   const candidate=await rpc(db,'rpd_onboarding_save_manual',{p_actor:actor,p_request:id,p_evidence:{last4:bank.account_number.slice(-4),ifsc:bank.ifsc,holder_name:bank.holder_name,bank_name:bank.bank_name,source:'manual',key_version:'v1',ciphertext:await encryptBank(bank,id,state.worker_id,env('RPD_BANK_ENCRYPTION_KEY_V1'),'v1'),fingerprint:await bankFingerprint(bank,env('RPD_BANK_FINGERPRINT_KEY'))}});
   return json({ok:true,bank_details_valid:true,contract:'mandatory-bank-v1',manual_candidate_id:candidate.candidate_id});
  }
  if(b.action==='save_manual'){
   const bank=manualBank(b),state=await rpc(db,'rpd_onboarding_state',{p_actor:actor});
   if(state.onboarding_state!=='draft')return json({error:{code:'draft_required'}},409);
   const evidence={last4:bank.account_number.slice(-4),ifsc:bank.ifsc,holder_name:bank.holder_name,bank_name:bank.bank_name,source:b.source,key_version:'v1',
    ciphertext:await encryptBank(bank,b.request_id,state.worker_id,env('RPD_BANK_ENCRYPTION_KEY_V1'),'v1'),fingerprint:await bankFingerprint(bank,env('RPD_BANK_FINGERPRINT_KEY'))};
   return json(await rpc(db,'rpd_onboarding_save_manual',{p_actor:actor,p_request:b.request_id,p_evidence:evidence}));
  }
  if(b.action==='confirm_manual')return json(await rpc(db,'rpd_onboarding_confirm_manual',{p_actor:actor,p_candidate:b.candidate_id}));
  if([b.session_id,b.manual_candidate_id,b.bank_details].filter(Boolean).length!==1)return json({error:{code:'bank_details_required'}},409);
  let acceptedCandidate=b.manual_candidate_id;
  if(b.bank_details){
   const accepted=toBank(b.bank_details);acceptedCandidate=await candidateId(actor,accepted);
   // Complete is the worker's explicit confirmation of the same previously validated bank.
   // Never create a candidate from completion; changed/unvalidated details cannot bypass validation.
   const saved=await rpc(db,'rpd_onboarding_manual_record',{p_actor:actor,p_candidate:acceptedCandidate});
   if(saved.fingerprint!==await bankFingerprint(accepted,env('RPD_BANK_FINGERPRINT_KEY'))||saved.holder_name!==accepted.holder_name||saved.bank_name!==accepted.bank_name)throw new Error('candidate_mismatch');
   if(!saved.confirmed_at)await rpc(db,'rpd_onboarding_confirm_manual',{p_actor:actor,p_candidate:acceptedCandidate});
  }
  if(acceptedCandidate){
   const record=await rpc(db,'rpd_onboarding_manual_record',{p_actor:actor,p_candidate:acceptedCandidate});
   if(!record.confirmed_at)return json({error:{code:'confirmation_required'}},409);
   if(record.key_version!=='v1')throw new Error('candidate_integrity_failed');
   const bank=await decryptBank(record.ciphertext,record.id,record.worker_id,env('RPD_BANK_ENCRYPTION_KEY_V1'),record.key_version);
   if(await bankFingerprint(bank,env('RPD_BANK_FINGERPRINT_KEY'))!==record.fingerprint)throw new Error('candidate_integrity_failed');
   return json(await rpc(db,'rpd_onboarding_complete_manual',{p_actor:actor,p_services:b.service_types,p_community:b.community,p_candidate:acceptedCandidate,p_bank:bank}));
  }
  let bank:unknown=null;
  if(b.session_id){
   const own=await rpc(db,'rpd_get',{p_actor:actor,p_session:b.session_id});
   if(!['confirmed','applied'].includes(own.state))return json({error:{code:'approval_required'}},409);
   const record=await rpc(db,'rpd_provider_record',{p_session:b.session_id});
   if(record.key_version!=='v1')throw new Error('candidate_integrity_failed');
   bank=await decryptBank(record.ciphertext,b.session_id,record.worker_id,env('RPD_BANK_ENCRYPTION_KEY_V1'),record.key_version);
   if(await bankFingerprint(bank as any,env('RPD_BANK_FINGERPRINT_KEY'))!==record.bank_fingerprint)throw new Error('candidate_integrity_failed');
  }
  return json(await rpc(db,'rpd_onboarding_complete',{p_actor:actor,p_services:b.service_types,p_community:b.community,p_session:b.session_id??null,p_bank:bank}));
 }catch(e){
  const raw=e instanceof Error?e.message:'';
  const allowed=['onboarding_disabled','draft_required','invalid_bank_details','bank_details_required','confirmation_required','request_id_conflict','verified_mobile_required','invalid_name','identity_changed','phone_already_registered','existing_worker_use_registered_flow','duplicate_worker','approval_required','bank_apply_disabled','pilot_or_policy_not_approved','registration_controls_must_be_off','candidate_integrity_failed','candidate_mismatch','bank_or_identity_changed','service_required','community_required'];
  const code=allowed.includes(raw)?raw:'onboarding_unavailable';
  return json({error:{code}},code==='onboarding_unavailable'?503:409);
 }
}
if(import.meta.main)Deno.serve(handler);
