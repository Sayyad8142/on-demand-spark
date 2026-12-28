import { PURPOSE } from './upi-penny-drop-domain.ts';
import { fixieProxy } from './cashfree-rpd-provider.ts';
export type Config={enabled:boolean;actor:string;proxyUrl:string;clientId:string;clientSecret:string;publicKeyAuth:boolean};
export type Transport={request:(url:string,init:RequestInit)=>Promise<Response>;close:()=>void};
export function transport(proxy:string):Transport{
 const client=Deno.createHttpClient({proxy:fixieProxy(proxy)});
 return {request:(url,init)=>fetch(url,{...init,client}),close:()=>client.close()};
}
const errorCodes=['invalid_request','invalid_verification_id','verification_id_missing','authentication_failed','ip_validation_failed','x-client-id_missing','x-client-secret_missing','x-client-secret_value_invalid','insufficient_balance','request_failed','verification_failed','too_many_requests_per_operation','too_many_requests_per_ip','api_error'];
export class ProviderError extends Error{constructor(public httpStatus:number|null,public code:string){super(code);}}
async function boundedBody(response:Response){
 if(!response.body)throw Error('provider_response_invalid');const reader=response.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>65536)throw Error('provider_response_invalid');chunks.push(r.value);}const all=new Uint8Array(size);let n=0;for(const c of chunks){all.set(c,n);n+=c.length;}return JSON.parse(new TextDecoder().decode(all));}finally{await reader.cancel().catch(()=>{});}
}
export async function createRequest(c:Config,body:{reference:string;vpa:string;name:string;worker:string;consentedAt:string},factory=transport):Promise<unknown>{
 if(!c.enabled)throw Error('feature_disabled');
 if(!c.clientId||!c.clientSecret)throw Error('configuration_missing');
 if(c.publicKeyAuth)throw Error('signature_contract_required'); // Never silently omit required 2FA.
 if(!/^upd_[a-f0-9]{32}$/.test(body.reference)||body.vpa!=='success@upi'||!/^worker_[a-f0-9-]{36}$/.test(body.worker))throw Error('invalid_provider_request');
 fixieProxy(c.proxyUrl);const t=factory(c.proxyUrl);
 try{
 const response=await t.request('https://sandbox.cashfree.com/verification/upi/penny-drop',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','x-api-version':'2024-12-01','x-client-id':c.clientId,'x-client-secret':c.clientSecret},body:JSON.stringify({verification_id:body.reference,vpa:body.vpa,name:body.name,merchant_user_id:body.worker,user_consent:{obtained:true,type:'EXPLICIT',timestamp:body.consentedAt,purpose:PURPOSE}})});
 const data=await boundedBody(response);
 if(!response.ok){const code=data&&typeof data==='object'&&errorCodes.includes(data.code)?data.code:'unrecognized_provider_error';throw new ProviderError(response.status,code);}
 return data;
 }catch(e){if(e instanceof ProviderError)throw e;throw new ProviderError(null,'provider_outcome_unknown');}finally{t.close();}
}
