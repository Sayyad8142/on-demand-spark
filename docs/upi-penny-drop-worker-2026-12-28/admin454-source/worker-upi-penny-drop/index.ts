// STAGED ONLY. Do not copy into supabase/functions without separate installation/deployment approval.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { env, server, rpc } from '../_shared/rpd-runtime.ts';
import { updHandler } from '../_shared/upi-penny-drop-handler.ts';
import { createRequest } from '../_shared/upi-penny-drop-provider.ts';
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:{code:'method_not_allowed'}},405);
 try{
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return json({error:{code:'unauthorized'}},401);
 const db=server();const user=await db.auth.getUser(token);if(user.error||!user.data.user)return json({error:{code:'unauthorized'}},401);
 if(Number(req.headers.get('Content-Length')??0)>4096)return json({error:{code:'invalid_request'}},400);
 const text=await req.text();if(text.length>4096)return json({error:{code:'invalid_request'}},400);
 let body:unknown;try{body=JSON.parse(text);}catch{return json({error:{code:'invalid_request'}},400);}
 return json(await updHandler(user.data.user.id,body,{rpc:(n,a)=>rpc(db,n,a),now:()=>Date.now(),encryptionKey:env('RPD_BANK_ENCRYPTION_KEY_V1'),fingerprintKey:env('RPD_BANK_FINGERPRINT_KEY'),create:createRequest,config:{enabled:env('CASHFREE_UPD_SANDBOX')==='approved_sandbox',actor:env('CASHFREE_UPD_SANDBOX_ACTOR_ID'),clientId:env('CASHFREE_SECURE_ID_TEST_CLIENT_ID'),clientSecret:env('CASHFREE_SECURE_ID_TEST_CLIENT_SECRET'),proxyUrl:env('FIXIE_URL'),publicKeyAuth:env('CASHFREE_UPD_PUBLIC_KEY_AUTH')!=='disabled_confirmed'}}));
 }catch(e){const raw=e instanceof Error?e.message:'';const code=['feature_disabled','configuration_missing','invalid_request','consent_expired','sandbox_vpa_not_allowed','not_found','request_conflict','single_creation_used','review_required','not_confirmable','signature_contract_required'].includes(raw)?raw:'verification_unavailable';return json({error:{code}},code==='invalid_request'?400:code==='not_found'?404:['feature_disabled','configuration_missing','verification_unavailable'].includes(code)?503:409);}
}
if(import.meta.main)Deno.serve(handler);
