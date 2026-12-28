import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@4';
import { server,env,rpc } from '../_shared/rpd-runtime.ts';
import { cashfreeSignature,CF_EVENTS,CF_PROVIDER } from '../_shared/cashfree-rpd-domain.ts';
import { cashfreeActor,cashfreeRefresh } from '../_shared/cashfree-rpd-runtime.ts';
const payload=z.object({event_type:z.enum(CF_EVENTS),data:z.object({verification_id:z.string().regex(/^rpd_[a-f0-9]{32}$/),ref_id:z.union([z.string().regex(/^\d{1,20}$/),z.number().int().positive().max(Number.MAX_SAFE_INTEGER)]),status:z.enum(['SUCCESS','EXPIRED','FAILURE'])}).passthrough()}).passthrough();
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{...corsHeaders,'Cache-Control':'no-store'}});
export async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:{code:'method_not_allowed'}},405);
 if(env('CASHFREE_SECURE_ID_SANDBOX')!=='approved_sandbox')return json({error:{code:'cashfree_sandbox_disabled'}},503);
 try{
  const raw=await req.text();if(raw.length>32768)return json({error:{code:'invalid_request'}},400);
  const secret=env('CASHFREE_SECURE_ID_TEST_WEBHOOK_SECRET')||env('CASHFREE_SECURE_ID_TEST_CLIENT_SECRET');
  if(!await cashfreeSignature(raw,req.headers,secret))return json({error:{code:'invalid_signature'}},401);
  let value:unknown;try{value=JSON.parse(raw);}catch{return json({error:{code:'invalid_request'}},400);}
  const parsed=payload.safeParse(value);if(!parsed.success)return json({error:{code:'invalid_request'}},400);
  const b=parsed.data,db=server();
  const id=await rpc(db,'rpd_find_provider',{p_provider:`cf_test_${b.data.ref_id}`,p_reference:b.data.verification_id});
  if(!id)return json({received:true,ignored:true});
  const record=await rpc(db,'rpd_provider_record',{p_session:id});
  if(record?.provider!==CF_PROVIDER||record.reference_id!==b.data.verification_id||record.provider_id&&record.provider_id!==`cf_test_${b.data.ref_id}`)return json({error:{code:'provider_binding_mismatch'}},409);
  if(!cashfreeActor(record.actor_id)||await rpc(db,'rpd_onboarding_authorize',{p_actor:record.actor_id})!==true)return json({error:{code:'cashfree_sandbox_disabled'}},503);
  // Body-signature v1 does not bind event_type; GET only the known signed reference, never trust callback bank data.
  // Durable ingestion is row-locked and terminal states never regress; duplicate callbacks cannot repeat creation.
  await cashfreeRefresh(db,id);
  return json({received:true,sandbox:true});
 }catch{return json({error:{code:'cashfree_webhook_unavailable'}},503);}
}
if(import.meta.main)Deno.serve(handler);
