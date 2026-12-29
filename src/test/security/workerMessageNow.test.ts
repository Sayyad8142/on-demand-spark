// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Webhook } from 'standardwebhooks';
import { createCandidateHook, type CandidateConfig, type HookEvent, type Receipt, type Receipts, type Outcome } from '../../../docs/worker-message-now-2026-12-26/candidate/hook';
import { createMessageNowSender, type MessageNowConfig } from '../../../docs/worker-message-now-2026-12-26/candidate/messageNow';
import { officialSignatureVerifier } from '../../../docs/worker-message-now-2026-12-26/candidate/signature';
import OFF from '../../../docs/worker-message-now-2026-12-26/candidate/OFF.json';
const secret = 'whsec_' + Buffer.from('fabricated-offline-signature-fixture').toString('base64');
const signer = new Webhook(secret);
const event: HookEvent = { user: { id: '11111111-1111-4111-8111-111111111111', phone: '+919876543210' }, sms: { otp: '001234' } };
const config = (): CandidateConfig => ({ enabled: true, accountConfirmed: true, pricingConfirmed: true, dltConfirmed: true, projectScopeConfirmed: true, testPhones: new Set([event.user.phone]) });
const verify = officialSignatureVerifier(Webhook, 'v1,' + secret);
const req = (body: unknown = event, id = 'offline-event-1', timestamp = new Date()) => {
  const raw = JSON.stringify(body);
  return new Request('https://isolated.invalid/hook', { method: 'POST', body: raw, headers: {
    'webhook-id': id, 'webhook-timestamp': String(Math.floor(timestamp.getTime()/1000)),
    'webhook-signature': signer.sign(id, timestamp, raw),
  } });
};
function receipts() {
  const state = new Map<string, Receipt>();
  const store: Receipts = {
    claim: vi.fn(async id => { const old = state.get(id); if (old) return old; state.set(id, 'pending'); return 'new'; }),
    finish: vi.fn(async (id, value) => { state.set(id, value); }),
  };
  return { store, state };
}
describe('OFF Worker signed SMS candidate', () => {
  let send: ReturnType<typeof vi.fn<(event: HookEvent) => Promise<Outcome>>>; let c: CandidateConfig; let r: ReturnType<typeof receipts>;
  beforeEach(() => { send = vi.fn(async () => 'accepted' as Outcome); c = config(); r = receipts(); });
  const handler = () => createCandidateHook({ verify, config: c, receipts: r.store, send });
  it('keeps all activation gates, fallback and deployment entry OFF in the saved package', () => {
    expect(OFF).toMatchObject({ enabled: false, accountConfirmed: false, pricingConfirmed: false, dltConfirmed: false, projectScopeConfirmed: false, automaticFallback: false, deploymentEntry: null, durableReceiptAdapter: null, testPhones: [] });
  });
  it('verifies an authentic signed fixture and preserves the Supabase code including leading zeros', async () => {
    const response = await handler()(req()); expect(response.status).toBe(200); expect(await response.json()).toEqual({}); expect(send).toHaveBeenCalledExactlyOnceWith(event);
  });
  it('rejects unsigned requests before claiming or sending', async () => {
    const response = await handler()(new Request('https://isolated.invalid/hook', { method: 'POST', body: JSON.stringify(event) }));
    expect(response.status).toBe(401); expect(r.store.claim).not.toHaveBeenCalled(); expect(send).not.toHaveBeenCalled();
  });
  it('rejects a modified body with an original signature', async () => {
    const original=req(); const response=await handler()(new Request(original.url, { method:'POST', headers:original.headers, body:JSON.stringify({...event,sms:{otp:'654321'}}) }));
    expect(response.status).toBe(401); expect(send).not.toHaveBeenCalled();
  });
  it.each([-360,360])('rejects timestamp outside official tolerance (%s seconds)', async seconds => {
    const response=await handler()(req(event, 'expired-signature',new Date(Date.now()+seconds*1000))); expect(response.status).toBe(401);expect(send).not.toHaveBeenCalled();
  });
  it('supports signed secret rotation when one signature matches', async () => {
    const request=req();request.headers.set('webhook-signature','v1,invalid '+request.headers.get('webhook-signature'));
    expect((await handler()(request)).status).toBe(200);
  });
  it.each(['enabled','accountConfirmed','pricingConfirmed','dltConfirmed','projectScopeConfirmed'] as const)('fails closed when %s is not approved', async key => {
    c[key]=false;expect((await handler()(req())).status).toBe(403);expect(send).not.toHaveBeenCalled();expect(r.store.claim).not.toHaveBeenCalled();
  });
  it('will not send to an unlisted production phone', async () => {
    expect((await handler()(req({...event,user:{...event.user,phone:'+919876543211'}}))).status).toBe(403);expect(send).not.toHaveBeenCalled();
  });
  it.each(['1234','1234567',123456,'12x456'])('rejects an invalid code %s without generating or correcting it', async otp => {
    expect((await handler()(req({...event,sms:{otp}}))).status).toBe(400);expect(send).not.toHaveBeenCalled();
  });
  it.each(['+15555555555','9876543210','+910000000000'])('refuses noncanonical/non-Indian number %s',async phone=>{
    expect((await handler()(req({...event,user:{...event.user,phone}}))).status).toBe(400);expect(send).not.toHaveBeenCalled();
  });
  it('requires durable receipts; no provider request if missing',async()=>{
    const h=createCandidateHook({verify,config:c,send});expect((await h(req())).status).toBe(503);expect(send).not.toHaveBeenCalled();
  });
  it('fails closed if claim storage is unavailable',async()=>{
    vi.mocked(r.store.claim).mockRejectedValue(new Error('fixture failure'));expect((await handler()(req())).status).toBe(503);expect(send).not.toHaveBeenCalled();
  });
  it('returns a successful retry without sending twice',async()=>{
    const h=handler();expect((await h(req())).status).toBe(200);expect((await h(req())).status).toBe(200);expect(send).toHaveBeenCalledTimes(1);
  });
  it('an in-flight duplicate does not send again',async()=>{
    let finish!: (o:Outcome)=>void;send.mockReturnValue(new Promise<Outcome>(resolve=>{finish=resolve}));const h=handler();const a=h(req());
    await vi.waitFor(()=>expect(send).toHaveBeenCalledTimes(1));expect((await h(req())).status).toBe(409);finish('accepted');expect((await a).status).toBe(200);expect(send).toHaveBeenCalledTimes(1);
  });
  it.each(['rejected','unknown'] as const)('does not retry or fall back after %s',async outcome=>{
    send.mockResolvedValue(outcome);const h=handler();expect((await h(req())).status).toBe(502);expect((await h(req())).status).toBe(409);expect(send).toHaveBeenCalledTimes(1);
  });
  it('a thrown send is unknown; raw provider errors never leak',async()=>{
    send.mockRejectedValue(new Error('fixture with phone '+event.user.phone+' code '+event.sms.otp));const response=await handler()(req());
    expect(response.status).toBe(502);const body=await response.text();expect(body).not.toContain(event.user.phone);expect(body).not.toContain(event.sms.otp);
  });
  it('receipt-write failure retains pending and prevents a duplicate',async()=>{
    vi.mocked(r.store.finish).mockRejectedValue(new Error('fixture failure'));const h=handler();expect((await h(req())).status).toBe(503);expect((await h(req())).status).toBe(409);expect(send).toHaveBeenCalledTimes(1);
  });
  it('rejects wrong method and oversized body without sending',async()=>{
    expect((await handler()(new Request('https://isolated.invalid/hook'))).status).toBe(405);
    expect((await handler()(new Request('https://isolated.invalid/hook',{method:'POST',body:'x'.repeat(8193)}))).status).toBe(413);expect(send).not.toHaveBeenCalled();
  });
});
const mc:MessageNowConfig={ customerId:'offline-customer',password:'offline-password',senderId:'DIDINW',templateId:'offline-template',entityId:'offline-entity',messageTemplate:'<#> Didi Now code: {{OTP}}. Do not share.\nAbCdEfGhI12' };
const good={responseCode:200,data:{responseCode:'200',errorMessage:null,transactionId:'offline-transaction'}};
function fakeProvider(result:unknown=good,status=200){return vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({status:200,token:'offline-token'}))).mockResolvedValueOnce(new Response(JSON.stringify(result),{status}));}
describe('Message Now exact-code transport (fake network only)',()=>{
  it('uses SMS message mode, not VerifyNow code generation; never calls validateOtp',async()=>{
    const fetcher=fakeProvider();expect(await createMessageNowSender(mc,fetcher)(event)).toBe('accepted');expect(fetcher).toHaveBeenCalledTimes(2);
    const u=new URL(fetcher.mock.calls[1][0]);expect(u.searchParams.get('type')).toBe('SMS');expect(u.searchParams.get('messageType')).toBe('OTP');
    expect(u.searchParams.get('countryCode')).toBe('91');expect(u.searchParams.get('mobileNumber')).toBe('9876543210');
    expect(u.searchParams.get('message')).toBe('<#> Didi Now code: 001234. Do not share.\nAbCdEfGhI12');expect(u.searchParams.has('otpLength')).toBe(false);
    expect(u.searchParams.get('templateId')).toBe('offline-template');expect(u.searchParams.get('entityId')).toBe('offline-entity');
    expect(fetcher.mock.calls[1][1]).toMatchObject({method:'POST',redirect:'error',headers:{authToken:'offline-token'}});
    expect(fetcher.mock.calls.every(([url])=>!url.includes('validateOtp'))).toBe(true);
  });
  it.each([{}, {responseCode:200}, {responseCode:200,data:{responseCode:200}}])('does not treat incomplete HTTP 200 as accepted',async body=>{
    expect(await createMessageNowSender(mc,fakeProvider(body))(event)).toBe('unknown');
  });
  it('does not accept a nested rejection or error message',async()=>{
    expect(await createMessageNowSender(mc,fakeProvider({responseCode:200,data:{...good.data,responseCode:700}}))(event)).toBe('rejected');
    expect(await createMessageNowSender(mc,fakeProvider({responseCode:200,data:{...good.data,errorMessage:'fixture failure'}}))(event)).toBe('rejected');
  });
  it('HTTP failure and network timeout after send are unknown without fallback',async()=>{
    const f=fakeProvider(good,500);expect(await createMessageNowSender(mc,f)(event)).toBe('unknown');expect(f).toHaveBeenCalledTimes(2);
    const g=fakeProvider();g.mockReset().mockResolvedValueOnce(new Response(JSON.stringify({status:200,token:'offline-token'}))).mockRejectedValueOnce(new Error('fixture timeout'));
    expect(await createMessageNowSender(mc,g)(event)).toBe('unknown');expect(g).toHaveBeenCalledTimes(2);
  });
  it('a token failure makes zero SMS requests',async()=>{
    const f=vi.fn().mockResolvedValue(new Response('{}',{status:401}));expect(await createMessageNowSender(mc,f)(event)).toBe('rejected');expect(f).toHaveBeenCalledTimes(1);
  });
  it.each(['no-placeholder','{{OTP}}{{OTP}}','{{OTP}}'+'x'.repeat(160),'Code: {{OTP}} తెలుగు','Code: {{OTP}} ^'])('blocks an unapproved/multisegment template %s',messageTemplate=>{
    expect(()=>createMessageNowSender({...mc,messageTemplate},fakeProvider())).toThrow();
  });
  it('blocks missing DLT identifiers',()=>{
    expect(()=>createMessageNowSender({...mc,entityId:''},fakeProvider())).toThrow();expect(()=>createMessageNowSender({...mc,templateId:''},fakeProvider())).toThrow();
  });
});
