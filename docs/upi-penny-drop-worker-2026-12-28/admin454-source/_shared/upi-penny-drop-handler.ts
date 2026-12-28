import { inputSchema, result, encryptedEvidence, UPD_PROVIDER } from './upi-penny-drop-domain.ts';
import { type Config, createRequest, ProviderError } from './upi-penny-drop-provider.ts';
import { fixieProxy } from './cashfree-rpd-provider.ts';
export type Dependencies={rpc:(name:string,args:Record<string,unknown>)=>Promise<any>;config:Config;encryptionKey:string;fingerprintKey:string;now:()=>number;create:typeof createRequest};
export async function updHandler(actor:string,value:unknown,d:Dependencies){
 const parsed=inputSchema.safeParse(value);if(!parsed.success)throw Error('invalid_request');const b=parsed.data;
 if(b.action==='current'){
  const current=await d.rpc('upd_current',{p_actor:actor});
  let configured=d.config.enabled&&d.config.actor===actor&&!d.config.publicKeyAuth&&!!d.config.clientId&&!!d.config.clientSecret&&!!d.fingerprintKey;
  try{configured=configured&&atob(d.encryptionKey).length===32;fixieProxy(d.config.proxyUrl);}catch{configured=false;}
  return {...current,verification_ready:configured&&current.verification_ready===true};
 }
 if(b.action==='status')return d.rpc('upd_get',{p_actor:actor,p_session:b.session_id}); // local evidence only; no undocumented GET.
 if(b.action==='confirm')return d.rpc('upd_confirm',{p_actor:actor,p_session:b.session_id}); // DB never applies sandbox bank.
 // Creation alone requires the independent feature and DB policy; own status remains readable while OFF.
 if(!d.config.enabled||d.config.actor!==actor||await d.rpc('upd_authorize',{p_actor:actor})!==true)throw Error('feature_disabled');
 if(!d.encryptionKey||!d.fingerprintKey||!d.config.clientId||!d.config.clientSecret)throw Error('configuration_missing');
 if(d.config.publicKeyAuth)throw Error('signature_contract_required');
 try{if(atob(d.encryptionKey).length!==32)throw Error();fixieProxy(d.config.proxyUrl);}catch{throw Error('configuration_missing');}
 const at=Date.parse(b.consented_at);if(at>d.now()||d.now()-at>300000)throw Error('consent_expired');
 if(b.vpa!=='success@upi')throw Error('sandbox_vpa_not_allowed');
 const claim=await d.rpc('upd_claim',{p_actor:actor,p_request:b.request_id,p_vpa:b.vpa,p_consent:b.consent_version,p_consented_at:b.consented_at});
 if(claim.claimed){
 try{
 const value=await d.create(d.config,{reference:claim.verification_id,vpa:claim.vpa,name:claim.worker_name,worker:'worker_'+claim.worker_id,consentedAt:claim.consented_at});
 const r=result(value,claim.verification_id,claim.vpa,'worker_'+claim.worker_id,claim.worker_name);
 const evidence=await encryptedEvidence(r,claim.session_id,claim.worker_id,d.encryptionKey,d.fingerprintKey);
 await d.rpc('upd_record',{p_actor:actor,p_session:claim.session_id,p_evidence:evidence});
 }catch(e){const error=e instanceof ProviderError?{http_status:e.httpStatus,code:e.code}:{http_status:null,code:e instanceof Error&&['provider_binding_mismatch','provider_response_invalid','provider_response_incomplete'].includes(e.message)?e.message:'provider_outcome_unknown'};
 await d.rpc('upd_unknown',{p_actor:actor,p_session:claim.session_id,p_error:error});}
 }
 return {...await d.rpc('upd_get',{p_actor:actor,p_session:claim.session_id}),provider:UPD_PROVIDER,sandbox:true,sandbox_bank_not_registrable:true};
}
