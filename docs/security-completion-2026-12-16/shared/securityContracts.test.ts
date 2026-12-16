import { describe, it, expect } from 'bun:test';
import { legacyQrObjectKey, signAuthorizedQr } from './signedQr';
import { verifyServerPrice } from './paidPriceGuard';
const origin = 'https://fixture.supabase.co';
const quote = { base_price_inr: 150, loyalty_surge_amount: 10, surcharge_amount: -20, price_inr: 140 };
describe('private legacy QR capability', () => {
 it('converts a same-project legacy URL without deleting the object', () => { expect(legacyQrObjectKey(origin+'/storage/v1/object/public/worker-upi-qr/worker/image.png',origin)).toBe('worker/image.png'); });
 it('rejects external images, traversal and another bucket', () => { for (const ref of ['https://other.example/qr.png','../private.png',origin+'/storage/v1/object/public/worker-photos/a.png','worker/%2e%2e/a.png']) expect(()=>legacyQrObjectKey(ref,origin)).toThrow(); });
 it('no image remains no image without calling storage', async () => { expect(await signAuthorizedQr(null,origin,async()=>{throw new Error('must not run');})).toEqual({signedUrl:null,expiresIn:0}); });
 it('signs for five minutes only after the authorized reference is resolved', async () => { let expiry=0; const result=await signAuthorizedQr('worker/a.png',origin,async(key,ttl)=>{expect(key).toBe('worker/a.png');expiry=ttl;return origin+'/storage/v1/object/sign/worker-upi-qr/worker/a.png?token=fixture';});expect(expiry).toBe(300);expect(result.expiresIn).toBe(300); });
});
describe('server price validation without changing business rates', () => {
 it('preserves the existing negative slot discount', async()=>{expect(await verifyServerPrice({verifiedProfileId:'own',submitted:quote,resolveFresh:async()=>quote})).toEqual(quote);});
 it('refuses a self-consistent underpriced client quote', async()=>{await expect(verifyServerPrice({verifiedProfileId:'own',submitted:{...quote,base_price_inr:1,loyalty_surge_amount:0,surcharge_amount:0,price_inr:1},resolveFresh:async()=>quote})).rejects.toThrow('price_changed');});
 it('preserves committed prices when Admin rates change', async()=>{expect(await verifyServerPrice({verifiedProfileId:'own',submitted:{...quote,price_inr:1000},resolveFresh:async()=>{throw new Error('must not reprice');},committed:{profileId:'own',quote}})).toEqual(quote);});
 it('rejects another customers commitment', async()=>{await expect(verifyServerPrice({verifiedProfileId:'own',submitted:quote,resolveFresh:async()=>quote,committed:{profileId:'other',quote}})).rejects.toThrow('checkout_not_owned');});
 it('rejects nonfinite amounts and inconsistent totals',async()=>{for(const invalid of [{...quote,price_inr:NaN},{...quote,price_inr:139}]) await expect(verifyServerPrice({verifiedProfileId:'own',submitted:invalid,resolveFresh:async()=>quote})).rejects.toThrow('invalid_price');});
});
