vi.mock("@/lib/workerOperationalState", () => ({ readCurrentOperationalWorkerId: async () => "worker" }));
import { beforeEach, describe, expect, it, vi } from 'vitest';
const s = vi.hoisted(() => ({ session: { expires_at: 0, user: { id: 'login' } } as {expires_at:number;user:{id:string}}, offer: null as {id:string;status:string;timeout_at:string;offer_generation:number}|null, assigned: null as {id:string;worker_id:string;status:string}|null, rpc: vi.fn(), reads: [] as string[], refresh: vi.fn() }));
vi.mock('@/lib/bookingAck', () => ({ ackBookingDelivery: async () => {} }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: s.session }, error: null }), refreshSession: async () => { s.refresh(); return { error: null }; } },
  from: (table: string) => { s.reads.push(table); const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: table === 'workers' ? { id: 'worker' } : table === 'booking_requests' ? s.offer : s.assigned, error: null }) }; return q; },
  rpc: (...args: unknown[]) => s.rpc(...args),
} }));
import { tryAccept } from '../bookingActions';
import { classifyAcceptResult } from '../acceptOutcome';
import { acceptMessage } from '../acceptMessage';
import i18n from '@/i18n/config';
const request = '11111111-2222-4333-8444-555555555555';
beforeEach(() => {
  s.session = { expires_at: Math.floor(Date.now()/1000)+3600, user: { id: 'login' } };
  s.offer = { id: request, status: 'pending', timeout_at: new Date(Date.now()+60_000).toISOString(), offer_generation: 1 };
  s.assigned = null; s.reads = []; s.rpc.mockReset().mockResolvedValue({ data: { success: true, accepted: true }, error: null }); s.refresh.mockClear();
});
describe('P0 acceptance request and recovery', () => {
  it('120 synthetic requests retain exact booking/request/generation for immediate, scheduled and last-second offers', async () => {
    for (let n=0;n<120;n++) {
      const id = `synthetic-${n}`;
      s.offer.timeout_at = new Date(Date.now()+(n%3===2 ? 1000 : 60_000)).toISOString();
      expect(await tryAccept(id, 'ignored-attacker', s.offer.timeout_at, request)).toEqual({ success: true });
      expect(s.rpc).toHaveBeenLastCalledWith('try_accept_booking_v2', { p_booking_id: id, p_booking_request_id: request, p_offer_generation: 1 });
    }
    expect(s.rpc).toHaveBeenCalledTimes(120);
    expect(s.reads.filter(t=>t==='workers')).toHaveLength(0);
    expect(s.reads.filter(t=>t==='bookings')).toHaveLength(0);
  });
  it('server-monotonic foreground lease survives a wrong phone clock but cannot accept expired or replaced generations', async () => {
    const original = new Date(Date.now() - 5 * 60_000).toISOString();
    s.offer.timeout_at = original;
    expect((await tryAccept('b', undefined, original, request, { remaining: () => 20_000, generation: 1 })).success).toBe(true);
    expect((await tryAccept('b', undefined, original, request, { remaining: () => 0, generation: 1 })).error).toBe('offer-expired');
    expect((await tryAccept('b', undefined, original, request, { remaining: () => 20_000, generation: 2 })).error).toBe('offer-closed');
    expect(s.rpc).toHaveBeenCalledTimes(1);
  });
  it('recovers a committed assignment instead of posting another Accept from a closed own row', async () => {
    s.offer.status='accepted'; s.assigned={ id:'b', worker_id:'worker', status:'assigned' };
    expect(await tryAccept('b', undefined, s.offer.timeout_at, request)).toEqual({success:true,alreadyAccepted:true});
    expect(s.rpc).not.toHaveBeenCalled();
  });
  it('lost response: confirmed own active assignment recovers without another mutation', async () => {
    s.rpc.mockResolvedValue({data:null,error:{message:'Failed to fetch'}}); s.assigned={id:'b',worker_id:'worker',status:'assigned'};
    expect(await tryAccept('b')).toEqual({success:true,alreadyAccepted:true}); expect(s.rpc).toHaveBeenCalledTimes(1);
  });
  it('prefers additive Admin codes over conflicting legacy error text', async () => {
    s.rpc.mockResolvedValue({data:{success:false,accepted:false,code:'RETRYABLE_DATABASE_ERROR',error:'already assigned'},error:null});
    const result=await tryAccept('b'); expect(classifyAcceptResult(result)).toBe('retry');
    s.rpc.mockResolvedValue({data:{success:false,accepted:false,code:'OFFER_EXPIRED',error:'unknown'},error:null});
    expect((await tryAccept('b')).error).toBe('offer-expired');
  });
  it.each(['cancelled','completed','pending'])('recovery cannot claim an inactive %s booking', async status=> {
    s.offer.status='accepted'; s.assigned={id:'b',worker_id:'worker',status}; expect((await tryAccept('b')).success).toBe(false);
  });
  it('recovery cannot use a different worker or booking',async()=>{
    s.offer.status='accepted'; s.assigned={id:'b',worker_id:'other',status:'assigned'}; expect((await tryAccept('b')).success).toBe(false);
    s.assigned={id:'other',worker_id:'worker',status:'assigned'}; expect((await tryAccept('b')).success).toBe(false);
  });
  it('JWT race retries once with the identical v2 payload',async()=>{
    s.rpc.mockResolvedValueOnce({data:null,error:{message:'JWT expired'}}).mockResolvedValueOnce({data:{success:true,accepted:true},error:null});
    expect((await tryAccept('b')).success).toBe(true); expect(s.refresh).toHaveBeenCalledOnce(); expect(s.rpc.mock.calls[0]).toEqual(s.rpc.mock.calls[1]);
  });
  it('persistent JWT failures stop after one retry',async()=>{
    s.rpc.mockResolvedValue({data:null,error:{message:'JWT expired'}}); expect((await tryAccept('b')).success).toBe(false); expect(s.rpc).toHaveBeenCalledTimes(2);
  });
  it('account change during HTTP response never claims success',async()=>{
    s.rpc.mockImplementation(async()=>{s.session={expires_at:9999999999,user:{id:'other'}};return {data:{success:true},error:null};});
    expect((await tryAccept('b')).success).toBe(false);
  });
  it.each([{success:'true'},{success:true,accepted:false},null])('malformed/contradictory response cannot claim success',async data=>{
    s.rpc.mockResolvedValue({data,error:null}); expect((await tryAccept('b')).success).toBe(false);
  });
  it('temporary server duplicate-key error is not treated as an assigned booking',()=>{
    expect(classifyAcceptResult({success:false,error:'duplicate key value violates unique constraint'})).toBe('retry');
  });
  it('lost offer preserves the accurate assigned-elsewhere response',async()=>{
    s.offer.status='lost'; expect((await tryAccept('b')).error).toBe('booking-already-accepted'); expect(s.rpc).not.toHaveBeenCalled();
  });
  it('expired and older generation offers cannot issue a mutation',async()=>{
    expect((await tryAccept('b',undefined,new Date(Date.now()-1).toISOString(),request)).success).toBe(false);
    expect((await tryAccept('b',undefined,new Date(Date.now()+10_000).toISOString(),request)).error).toBe('offer-closed'); expect(s.rpc).not.toHaveBeenCalled();
  });
  it.each(['en','hi','te'])('worker-friendly failure categories are available in %s',async lang=>{
    await i18n.changeLanguage(lang); const errors=['offer-expired','booking-already-accepted','booking-cancelled','offer-closed','JWT expired','Your account is blocked','Worker is already busy','unknown'];
    for (const e of errors) { expect(acceptMessage(e)).not.toBe(e); expect(acceptMessage(e)).not.toMatch(/No more/); }
    expect(new Set(errors.map(acceptMessage)).size).toBe(errors.length);
    await i18n.changeLanguage('en');
  });
});
