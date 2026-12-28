/** Documented Reverse Penny Drop fields only. No payout/beneficiary writes. */
export type Bank = { account_number: string; ifsc: string; holder_name: string; bank_name: string; account_status: 'active' | 'unverified' };
/** Scanning supplies editable fields only; it is not provider verification. */
export function manualBank(value: { account_number: string; confirm_account_number: string; ifsc: string; holder_name: string; bank_name: string }): Bank {
 const account=value.account_number.replace(/\s/g,''),confirmation=value.confirm_account_number.replace(/\s/g,''),ifsc=value.ifsc.trim().toUpperCase();
 const holder=value.holder_name.trim(),name=value.bank_name.trim();
 if(!/^\d{9,18}$/.test(account)||account!==confirmation||!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)||holder.length<2||holder.length>100||name.length<2||name.length>100)throw new Error('invalid_bank_details');
 return {account_number:account,ifsc,holder_name:holder,bank_name:name,account_status:'unverified'};
}
export type Result = { outcome: 'pending' | 'failed' | 'invalid' } | { outcome: 'valid'; bank: Bank };
export function validationResult(value: any): Result {
 if (value?.entity !== 'fund_account.validation') throw new Error('invalid_provider_entity');
 if (value.status === 'failed') return { outcome: 'failed' };
 if (value.status !== 'completed') return { outcome: 'pending' };
 const r = value.validation_results ?? value.results;
 const bank = r?.bank_account ?? value.fund_account?.bank_account;
 const instrument = String(r?.validated_account_type ?? value.fund_account?.account_type ?? '').toLowerCase();
 const number = bank?.account_number, ifsc = bank?.bank_routing_code ?? bank?.ifsc;
 const holder = r?.registered_name, name = bank?.bank_name;
 if (instrument !== 'bank_account' || r?.account_status !== 'active' || typeof number !== 'string' || !/^\d{9,18}$/.test(number) ||
 typeof ifsc !== 'string' || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) || typeof holder !== 'string' || !holder.trim() || holder.length > 100 ||
 typeof name !== 'string' || !name.trim() || name.length > 100) return { outcome: 'invalid' };
 return { outcome: 'valid', bank: { account_number: number, ifsc, holder_name: holder.trim(), bank_name: name.trim(), account_status: 'active' } };
}
export function safeIntents(value: any): Record<string,string> {
 const out: Record<string,string> = {};
 const schemes: Record<string,string> = { intent_url: 'upi:', phonepe_url: 'phonepe:', gpay_url: 'tez:', paytm_url: 'paytmmp:', bhim_url: 'bhim:' };
 for (const [field, scheme] of Object.entries(schemes)) {
  const v = value?.[field];
  if (typeof v === 'string' && v.length < 4096) { try { if (new URL(v).protocol === scheme) out[field] = v; } catch { /* refuse invalid links */ } }
 }
 if (typeof value?.encoded_qr_code === 'string' && value.encoded_qr_code.length < 500000 && /^[A-Za-z0-9+/=]+$/.test(value.encoded_qr_code)) out.encoded_qr_code = value.encoded_qr_code;
 return out;
}
export async function signatureValid(body: string, signature: string | null, secret: string): Promise<boolean> {
 if (!secret || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
 const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
 const bytes = Uint8Array.from(signature.match(/../g)!, p => parseInt(p,16));
 return crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(body));
}
function decode(s: string) { return Uint8Array.from(atob(s),c=>c.charCodeAt(0)); }
function encode(v: Uint8Array) { return btoa(String.fromCharCode(...v)); }
export async function encryptBank(bank: Bank, session: string, worker: string, keyBase64: string, version: string) {
 const raw = decode(keyBase64); if (raw.length !== 32) throw new Error('encryption_key_invalid');
 const key = await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
 const nonce = crypto.getRandomValues(new Uint8Array(12));
 const aad = new TextEncoder().encode(`${version}:${session}:${worker}`);
 const ciphertext = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:aad},key,new TextEncoder().encode(JSON.stringify(bank))));
 return `${encode(nonce)}.${encode(ciphertext)}`;
}
export async function decryptBank(ciphertext: string, session: string, worker: string, keyBase64: string, version: string): Promise<Bank> {
 const [iv,data]=ciphertext.split('.');const raw=decode(keyBase64);if(raw.length!==32)throw new Error('encryption_key_invalid');
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:new TextEncoder().encode(`${version}:${session}:${worker}`)},key,decode(data));
 return JSON.parse(new TextDecoder().decode(plaintext));
}
export async function bankFingerprint(bank: Bank, secret: string) {
 if(!secret)throw new Error('fingerprint_key_missing');
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${bank.account_number}:${bank.ifsc}`))),b=>b.toString(16).padStart(2,'0')).join('');
}
