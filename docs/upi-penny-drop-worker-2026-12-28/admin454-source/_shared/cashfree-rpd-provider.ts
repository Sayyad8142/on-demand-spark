// Secure ID sandbox ONLY. No payout APIs, production hosts, direct fallback or POST retries.
export type CashfreeConfig={proxyUrl:string;clientId:string;clientSecret:string;enabled:boolean};
export function fixieProxy(value:string) {
 let url:URL;try{url=new URL(value);}catch{throw new Error('proxy_configuration_missing');}
 if(url.protocol!=='https:'||!['','443'].includes(url.port)||!/(^|\.)(usefixie\.com|getfixie\.com)$/.test(url.hostname)||!url.username||!url.password||url.search||url.hash||url.pathname!=='/')throw new Error('secure_proxy_configuration_required');
 const basicAuth={username:decodeURIComponent(url.username),password:decodeURIComponent(url.password)};
 url.username='';url.password='';return {url:url.toString(),basicAuth};
}
export type Transport=(url:string,init:RequestInit)=>Promise<Response>;
export function proxyTransport(proxyUrl:string):{request:Transport;close:()=>void} {
 const client=Deno.createHttpClient({proxy:fixieProxy(proxyUrl)});
 return {request:(url,init)=>fetch(url,{...init,client}),close:()=>client.close()};
}
export async function cashfreeRequest(config:CashfreeConfig,method:'GET'|'POST',reference:string,name?:string,transportFactory=proxyTransport) {
 if(!config.enabled)throw new Error('cashfree_sandbox_disabled');
 if(!config.clientId||!config.clientSecret)throw new Error('cashfree_configuration_missing');
 if(!/^rpd_[a-f0-9]{32}$/.test(reference))throw new Error('invalid_reference');
 const target=method==='POST'?'https://sandbox.cashfree.com/verification/reverse-penny-drop':`https://sandbox.cashfree.com/verification/remitter/status?verification_id=${encodeURIComponent(reference)}`;
 const transport=transportFactory(config.proxyUrl);
 try{const response=await transport.request(target,{method,redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','x-client-id':config.clientId,'x-client-secret':config.clientSecret},...(method==='POST'?{body:JSON.stringify({verification_id:reference,name})}:{})});
  if(!response.ok){await response.body?.cancel();throw new Error(`cashfree_http_${response.status}`);}
  const raw=await response.text();if(raw.length>750000)throw new Error('provider_response_invalid');return JSON.parse(raw);
 }catch(error){if(error instanceof Error&&/^cashfree_http_\d+$/.test(error.message))throw error;throw new Error('cashfree_transport_or_response_unknown');}finally{transport.close();}
}
