import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@4';
import { env,server,rpc } from '../_shared/rpd-runtime.ts';
import { bankFingerprint,decryptBank } from '../_shared/rpd-domain.ts';
const bankSchema=z.object({holder:z.string().trim().min(2).max(100),account:z.string().regex(/^[0-9]{9,18}$/),confirmation:z.string().regex(/^[0-9]{9,18}$/),ifsc:z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/),bankName:z.string().trim().min(2).max(60)}).strict().refine(b=>b.account===b.confirmation);
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('prepare'),full_name:z.string().trim().min(2).max(100)}).strict(),
 z.object({action:z.literal('current')}).strict(),
 z.object({action:z.literal('validate_bank'),bank_details:bankSchema}).strict(),
 z.object({action:z.literal('complete'),service_types:z.array(z.string().trim().min(1).max(100)).min(1).max(20),community:z.string().trim().min(1).max(100),session_id:z.uuid().nullable().optional(),bank_details:bankSchema.optional()}).strict()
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
  if(!auth.data.user.phone_confirmed_at || !/^91[6-9][0-9]{9}$/.test((auth.data.user.phone??'').replace(/[^0-9]/g,'')))return json({error:{code:'verified_mobile_required'}},409);
  // New onboarding is isolated only. Existing registered endpoint is unchanged by default.
  if(env('RPD_ONBOARDING')!=='isolated'||!env('SUPABASE_URL')||env('SUPABASE_URL').includes('paywwbuqycovjopryele'))return json({error:{code:'onboarding_disabled'}},503);
  const text=await req.text();if(text.length>8192)return json({error:{code:'invalid_request'}},400);
  let data:unknown;try{data=JSON.parse(text);}catch{return json({error:{code:'invalid_request'}},400);}
  const parsed=schema.safeParse(data);if(!parsed.success)return json({error:{code:'invalid_request'}},400);
  const b=parsed.data;
  if(b.action==='prepare')return json(await rpc(db,'rpd_onboarding_prepare',{p_actor:actor,p_name:b.full_name}));
  if(b.action==='current')return json(await rpc(db,'rpd_onboarding_state',{p_actor:actor}));
  // Validate the own authenticated draft. No bank values are echoed or persisted here.
  if(b.action==='validate_bank'){
   const state=await rpc(db,'rpd_onboarding_state',{p_actor:actor});
   if(state.onboarding_state!=='draft')return json({error:{code:'onboarding_incomplete'}},409);
   await rpc(db,'rpd_validate_onboarding_bank',{p_bank:b.bank_details});
   return json({ok:true,bank_details_valid:true,contract:'mandatory-bank-v1'});
  }
  if((!b.session_id&&!b.bank_details)||(b.session_id&&b.bank_details))return json({error:{code:'bank_details_required'}},400);
  let bank:unknown=b.bank_details??null;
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
  const allowed=['verified_mobile_required','invalid_name','identity_changed','phone_already_registered','existing_worker_use_registered_flow','duplicate_worker','approval_required','bank_apply_disabled','pilot_or_policy_not_approved','registration_controls_must_be_off','candidate_integrity_failed','candidate_mismatch','bank_or_identity_changed','service_required','community_required','bank_details_required','invalid_bank','account_holder_required','invalid_account','account_mismatch','invalid_ifsc','bank_name_required'];
  const code=allowed.includes(raw)?raw:'onboarding_unavailable';
  return json({error:{code}},code==='onboarding_unavailable'?503:409);
 }
}
if(import.meta.main)Deno.serve(handler);
