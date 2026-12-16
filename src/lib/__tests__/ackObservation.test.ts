import { beforeEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: h.invoke }, auth: { getSession: async () => ({data:{session:{access_token:`h.${btoa(JSON.stringify({exp:9999999999}))}.s`,user:{id:'own'}}}}) }, from: vi.fn() } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web', isNativePlatform: () => false } }));
import { ackBookingDelivery, flushPendingAcks, resetAckCache, pendingAckCount, buildAckBody, rememberAckToken } from '../bookingAck';
const token = `v1.${btoa(JSON.stringify({g:1,exp:9999999999}))}.signed`;
beforeEach(() => { resetAckCache(); h.invoke.mockReset(); });
it('delayed uploads preserve original time, app state and generation', async () => {
  h.invoke.mockRejectedValueOnce(Error('offline'));
  await ackBookingDelivery({ bookingId:'b', bookingRequestId:'r', event:'push_received', ackToken:token, clientEventAt:'2026-12-16T10:00:00Z', offerGeneration:1, observedAppState:'background' });
  expect(pendingAckCount()).toBe(1);
  h.invoke.mockResolvedValue({data:{ok:true},error:null});
  await flushPendingAcks();
  expect(h.invoke.mock.calls[1][1].body).toMatchObject({ client_event_at:'2026-12-16T10:00:00Z', offer_generation:1, app_state:'background' });
  expect(pendingAckCount()).toBe(0);
});
it('duplicate observations never replace original time while transport failed', async () => {
  h.invoke.mockRejectedValueOnce(Error('network'));
  const args = {bookingId:'b',bookingRequestId:'r',event:'popup_shown' as const,ackToken:token,offerGeneration:1};
  await ackBookingDelivery({...args,clientEventAt:'2026-12-16T10:00:00Z'});
  h.invoke.mockResolvedValue({data:{ok:true},error:null});
  await ackBookingDelivery({...args,clientEventAt:'2026-12-16T10:01:00Z'});
  expect(h.invoke.mock.calls[1][1].body.client_event_at).toBe('2026-12-16T10:00:00Z');
});
it('two dispatch generations create two observations, duplicate in each sends once', async () => {
  h.invoke.mockResolvedValue({data:{ok:true},error:null});
  for (const gen of [1,1,2,2]) await ackBookingDelivery({bookingId:'b',bookingRequestId:'r',event:'push_received',ackToken:token,offerGeneration:gen});
  expect(h.invoke).toHaveBeenCalledTimes(2);
});
it('skipped or refused ACK is never a delivery success', async () => {
  h.invoke.mockResolvedValue({data:{skipped:true},error:null});
  await ackBookingDelivery({bookingId:'b',event:'push_received',ackToken:token});
  await ackBookingDelivery({bookingId:'b',event:'push_received',ackToken:token});
  expect(h.invoke).toHaveBeenCalledTimes(2);
});
it('incorrect client clock is supplementary and never overwrites server occurred_at', () => {
  const body = buildAckBody({bookingId:'b',event:'worker_seen',clientEventAt:'2099-01-01T00:00:00Z'});
  expect(body.client_event_at).toBe('2099-01-01T00:00:00Z');
  expect(body).not.toHaveProperty('occurred_at');
});
it('logout clears old pending observations', async () => {
  h.invoke.mockRejectedValue(Error('offline'));
  await ackBookingDelivery({bookingId:'b',event:'push_received',ackToken:token});
  resetAckCache();
  expect(pendingAckCount()).toBe(0);
});

it.each([{ok:false}, {logged:false}, {stale_generation:true,applied:false}])('negative 200 reply %j cannot count as delivery', async data => {
  h.invoke.mockResolvedValue({data,error:null});
  for (let i=0;i<2;i++) await ackBookingDelivery({bookingId:'b',bookingRequestId:'r',event:'push_received',ackToken:token});
  expect(h.invoke).toHaveBeenCalledTimes(2);
});
it('generation-aware 400 cannot downgrade to an unattributed legacy ACK', async () => {
  h.invoke.mockResolvedValue({data:null,error:{context:{status:400}}});
  await ackBookingDelivery({bookingId:'b',bookingRequestId:'r',event:'push_received',ackToken:token,offerGeneration:1});
  expect(h.invoke).toHaveBeenCalledTimes(1);
});

it('an unbound delayed observation never adopts a newer booking-alias token', async () => {
  h.invoke.mockRejectedValueOnce(Error('offline'));
  await ackBookingDelivery({bookingId:'b',event:'push_received'});
  rememberAckToken({bookingId:'b',bookingRequestId:'new-r',ackToken:token});
  h.invoke.mockResolvedValue({data:{ok:true},error:null});
  await flushPendingAcks();
  expect(h.invoke.mock.calls[1][1].body).not.toHaveProperty('ack_token');
  expect(h.invoke.mock.calls[1][1].body).not.toHaveProperty('offer_generation');
});
