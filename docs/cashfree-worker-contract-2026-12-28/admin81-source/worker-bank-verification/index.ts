import { cashfreeHandler } from '../_shared/cashfree-rpd-handler.ts';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@4';
import { bankFingerprint,decryptBank,safeIntents } from '../_shared/rpd-domain.ts';
import { providerRequest } from '../_shared/rpd-provider.ts';
import { env,server,rpc,providerConfig,ingest,refresh } from '../_shared/rpd-runtime.ts';
const bodySchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('current')}).strict(),
 z.object({action:z.literal('create'),request_id:z.uuid(),consent_version:z.literal('rpd-consent-v1'),consent:z.literal(true)}).strict(),
 z.object({action:z.literal('retry'),request_id:z.uuid(),consent_version:z.literal('rpd-consent-v1'),consent:z.literal(true),previous_session_id:z.uuid()}).strict(),
 z.object({action:z.literal('status'),session_id:z.uuid()}).strict(),
 z.object({action:z.literal('confirm'),session_id:z.uuid(),confirm:z.literal(true)}).strict(),
]);
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:{code:'method_not_allowed'}},405);
 try{
  const db=server(),token=(req.headers.get('Authorization')??'').replace(/^Bearer\s+/i,'');
  const user=await db.auth.getUser(token);if(user.error||!user.data.user)return json({error:{code:'unauthorized'}},401);
  const actor=user.data.user.id;
  if(Number(req.headers.get('Content-Length')??0)>8192)return json({error:{code:'invalid_request'}},400);
  const rawBody=await req.text();if(rawBody.length>8192)return json({error:{code:'invalid_request'}},400);
  let parsed:unknown;try{parsed=JSON.parse(rawBody);}catch{return json({error:{code:'invalid_request'}},400);}
  if((parsed as any)?.provider==='cashfree_secure_id_sandbox')return json(await cashfreeHandler(db,actor,parsed));
  const body=bodySchema.safeParse(parsed);if(!body.success)return json({error:{code:'invalid_request'}},400);
  const b=body.data;
  if(b.action==='current'){
   const current=await rpc(db,'rpd_current',{p_actor:actor});
   const mode=env('RPD_ONBOARDING'),url=env('SUPABASE_URL'),production=url.includes('paywwbuqycovjopryele');
   const target=url.startsWith('https://')&&(mode==='isolated'&&!production||mode==='controlled_pilot'&&production&&env('RPD_ONBOARDING_ACTOR_ID')===actor);
   const seconds=Number(env('RPD_INTENT_WINDOW_SECONDS'));
   const configured=target&&env('RPD_EXECUTION')==='approved'&&env('RAZORPAYX_KEY_ID').startsWith('rzp_live_')
    &&['RAZORPAYX_KEY_SECRET','RPD_BANK_ENCRYPTION_KEY_V1','RPD_BANK_FINGERPRINT_KEY','RPD_MERCHANT_ACCOUNT_ID','RAZORPAYX_WEBHOOK_SECRET','RPD_SOURCE_ACCOUNT_NUMBER'].every(k=>!!env(k))
    &&Number.isInteger(seconds)&&seconds>=60&&seconds<=3600;
   let allowed=false;if(configured){try{allowed=await rpc(db,'rpd_onboarding_verification_capability',{p_actor:actor})===true;}catch{/* missing capability fails closed */}}
   return json({...current,verification_ready:!!configured&&allowed,verification_contract:'rpd-onboarding-ready-v1'});
  }
  if(b.action==='create'||b.action==='retry'){
   // No arbitrary session expiry or automatic POST retry. A new request needs the prior session closed with payment/refund evidence.
   if(env('RPD_EXECUTION')!=='approved')return json({error:{code:'feature_disabled'}},503);
   if(!env('RPD_BANK_ENCRYPTION_KEY_V1')||!env('RPD_BANK_FINGERPRINT_KEY')||!env('RPD_MERCHANT_ACCOUNT_ID')||!env('RAZORPAYX_WEBHOOK_SECRET')||!env('RPD_SOURCE_ACCOUNT_NUMBER'))return json({error:{code:'merchant_configuration_missing'}},503);
   const seconds=Number(env('RPD_INTENT_WINDOW_SECONDS'));if(!Number.isInteger(seconds)||seconds<60||seconds>3600)return json({error:{code:'intent_window_unapproved'}},503);
   if(b.action==='retry'){const previous=await rpc(db,'rpd_get',{p_actor:actor,p_session:b.previous_session_id});
    if(!['failed','rejected'].includes(previous.state)||!['confirmed_refunded','confirmed_no_payment'].includes(previous.refund_status))return json({error:{code:'retry_not_safe'}},409);}
   const session=await rpc(db,'rpd_reserve',{p_actor:actor,p_request:b.request_id,p_consent:b.consent_version});
   const selected=await rpc(db,'rpd_provider_record',{p_session:session.session_id});
   if(selected.provider&&selected.provider!=='razorpayx')throw new Error('provider_binding_mismatch');
   const claim=await rpc(db,'rpd_claim_creation',{p_actor:actor,p_session:session.session_id,p_intent_seconds:seconds});
   if(claim.claimed){try{
    const value=await providerRequest(providerConfig(),'POST',claim.reference_id);
    await rpc(db,'rpd_record_creation',{p_session:session.session_id,p_provider:value.id,p_reference:value.reference_id??value.notes?.didi_rpd_reference,p_intents:safeIntents(value.upi_intent)});
    await ingest(db,session.session_id,value);
   }catch{await rpc(db,'rpd_unknown',{p_session:session.session_id});}}
   return json(await rpc(db,'rpd_get',{p_actor:actor,p_session:session.session_id}));
  }
  const ownRecord=await rpc(db,'rpd_get',{p_actor:actor,p_session:b.session_id});
  if(ownRecord.provider&&ownRecord.provider!=='razorpayx')throw new Error('provider_binding_mismatch');
  // Ownership verified above.
  // ownership before provider access/decryption
  if(b.action==='status'){
   await refresh(db,b.session_id);
   return json(await rpc(db,'rpd_get',{p_actor:actor,p_session:b.session_id}));
  }
  const confirmed=await rpc(db,'rpd_confirm',{p_actor:actor,p_session:b.session_id,p_confirm:true});
  if(confirmed.state!=='confirmed')return json(confirmed);
  if(['isolated','controlled_pilot'].includes(env('RPD_ONBOARDING'))){
   const onboarding=await rpc(db,'rpd_onboarding_state',{p_actor:actor});
   if(onboarding.onboarding_state==='draft')return json({...confirmed,onboarding_state:'draft',bank_application_pending_registration:true});
  }
  const record=await rpc(db,'rpd_provider_record',{p_session:b.session_id});
  if(record.key_version!=='v1')throw new Error('encryption_key_version_unavailable');
  const bank=await decryptBank(record.ciphertext,b.session_id,record.worker_id,env('RPD_BANK_ENCRYPTION_KEY_V1'),record.key_version);
  if(await bankFingerprint(bank,env('RPD_BANK_FINGERPRINT_KEY'))!==record.bank_fingerprint)throw new Error('candidate_integrity_failed');
  // DB bridge independently checks enabled flag, consent, approvals, old bank, and transfer guard.
  return json(await rpc(db,'rpd_apply',{p_actor:actor,p_session:b.session_id,p_bank:bank}));
 }catch(error){
  const raw=error instanceof Error?error.message:'';
  const allowed=['cashfree_sandbox_disabled','cashfree_configuration_missing','invalid_request','provider_binding_mismatch','feature_disabled','onboarding_disabled','pilot_payment_limit_reached','pilot_or_policy_not_approved','verification_in_progress','bank_apply_disabled','bank_or_identity_changed','approval_required','replacement_review_required','existing_transfer_needs_review','not_confirmable','confirmation_required','consent_required','merchant_configuration_missing','intent_window_unapproved'];
  const code=allowed.find(x=>raw===x)??(raw.includes('no rows')?'not_found':'verification_unavailable');
  return json({error:{code}},code==='not_found'?404:code==='feature_disabled'||code==='verification_unavailable'?503:409);
 }
}
if(import.meta.main)Deno.serve(handler);
