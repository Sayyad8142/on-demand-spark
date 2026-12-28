// Existing raw RazorpayX integration credentials only; do not relink a test connector to the live merchant.
// Only validation endpoints. No contacts, fund account creation, payouts, refunds or diagnostic writes.
export type ProviderConfig = { keyId: string; keySecret: string; sourceAccount: string; enabled: boolean };
export async function providerRequest(config: ProviderConfig, method: 'GET'|'POST', idOrReference: string, fetcher: typeof fetch = fetch): Promise<any> {
 if (method === 'POST' && !config.enabled) throw new Error('feature_disabled');
 if (!config.keyId.startsWith('rzp_live_') || !config.keySecret || (method === 'POST' && !config.sourceAccount)) throw new Error('merchant_configuration_missing');
 const path = method === 'POST' ? '/v1/fund_accounts/validations' : `/v1/fund_accounts/validations/${encodeURIComponent(idOrReference)}`;
 if (method === 'GET' && !/^fav_[A-Za-z0-9]+$/.test(idOrReference)) throw new Error('invalid_provider_id');
 if (method === 'POST' && !/^rpd_[a-f0-9]{32}$/.test(idOrReference)) throw new Error('invalid_reference');
 const response = await fetcher(`https://api.razorpay.com${path}`,{
  method,redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json',Authorization:'Basic '+btoa(config.keyId+':'+config.keySecret)},
  ...(method==='POST'?{body:JSON.stringify({source_account_number:config.sourceAccount,validation_type:'upi_intent',reference_id:idOrReference,notes:{didi_rpd_reference:idOrReference}})}:{})
 });
 // Error content may contain PII: never return or log raw provider bodies.
 if (!response.ok) { await response.body?.cancel(); throw new Error(`provider_http_${response.status}`); }
 return response.json();
}
