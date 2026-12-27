import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ session: { access_token: 'synthetic-jwt', user: { id: 'own-login' } } as any, rpc: vi.fn(), native: false }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: state.session } }) }, rpc: state.rpc } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => state.native, getPlatform: () => state.native ? 'android' : 'web' } }));
import { verifyDisplayOffer } from '../verifiedDisplayOffer';
const server = Date.parse('2026-12-27T08:00:00Z');
const hint = { bookingId: 'booking', bookingRequestId: 'request', diagnosticOfferGeneration: 3 };
const row = { id: 'request', booking_id: 'booking', status: 'pending', timeout_at: new Date(server + 60_000).toISOString(), offer_generation: 3,
  bookings: { id: 'booking', status: 'pending', worker_id: null, booking_type: 'instant', prealert_sent: false } };
const snapshot = (rows: unknown = [row]) => ({ data: { rows, server_at: new Date(server).toISOString() }, error: null });
beforeEach(() => { state.rpc.mockReset(); state.native = false; state.session = { access_token: 'synthetic-jwt', user: { id: 'own-login' } }; });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it('exact authenticated JSON snapshot is read once regardless of phone clock or CORS Date', async () => {
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
  vi.spyOn(Date, 'now').mockReturnValue(server + 86400000);
  state.rpc.mockResolvedValue(snapshot());
  const out = await verifyDisplayOffer(hint);
  expect(out?.remaining()).toBeGreaterThan(58000);
  expect(fetcher).not.toHaveBeenCalled();
  expect(state.rpc).toHaveBeenCalledExactlyOnceWith('get_my_offer_snapshot', { p_booking_id: 'booking', p_booking_request_id: 'request' });
});
it.each([undefined, null, '', 'not-a-time'])('missing or invalid JSON server time %s fails closed', async server_at => {
  state.rpc.mockResolvedValue({ data: { rows: [row], server_at }, error: null });
  expect(await verifyDisplayOffer(hint)).toBeNull();
});
it('network failure remains retryable without a cached success', async () => {
  state.rpc.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(snapshot());
  expect(await verifyDisplayOffer(hint)).toBeNull();
  expect((await verifyDisplayOffer(hint))?.remaining()).toBeGreaterThan(0);
  expect(state.rpc).toHaveBeenCalledTimes(2);
});
it('account change during response cannot authorize old-account display', async () => {
  state.rpc.mockImplementation(async () => {
    state.session = { access_token: 'other-synthetic-jwt', user: { id: 'other-login' } };
    return snapshot();
  });
  expect(await verifyDisplayOffer(hint)).toBeNull();
});
it.each([{ data: null, error: null }, { data: null, error: { code: 'PGRST202' } }, { data: snapshot().data, error: { code: '42501' } }])('missing reader or permission error has no fallback', async answer => {
  state.rpc.mockResolvedValue(answer);
  expect(await verifyDisplayOffer(hint)).toBeNull();
  expect(state.rpc).toHaveBeenCalledTimes(1);
});
it.each([[], [row, row], [{ ...row, status: 'lost' }], [{ ...row, offer_generation: 4 }], [{ ...row, timeout_at: new Date(server - 1).toISOString() }], [{ ...row, bookings: { ...row.bookings, worker_id: 'new-worker' } }]].map(rows => ({ rows })))('closed, reassigned, ambiguous or stale snapshots never authorize display', async ({ rows }) => {
  state.rpc.mockResolvedValue(snapshot(rows));
  expect(await verifyDisplayOffer(hint)).toBeNull();
});
it('subtracts the complete RPC duration and keeps countdown monotonic', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(100).mockReturnValueOnce(600).mockReturnValueOnce(1600).mockReturnValueOnce(2600);
  state.rpc.mockResolvedValue(snapshot());
  const out = await verifyDisplayOffer(hint);
  expect(out?.remaining()).toBe(57500);
  expect(out?.remaining()).toBe(56500);
  expect(clock).toHaveBeenCalledTimes(4);
});
it('signed-out and unidentified offers never call the reader', async () => {
  state.session = null;
  expect(await verifyDisplayOffer(hint)).toBeNull();
  expect(await verifyDisplayOffer({ bookingId: 'booking' })).toBeNull();
  expect(state.rpc).not.toHaveBeenCalled();
});
it('Android keeps the native verified snapshot and never calls the browser RPC', async () => {
  state.native = true;
  const verifyBookingOffer = vi.fn(async () => ({ valid: true, expiresAt: (server + 60000) / 1000, remainingMillis: 59000, generation: 3 }));
  vi.stubGlobal('Capacitor', { Plugins: { OverlayPlugin: { verifyBookingOffer } } });
  const out = await verifyDisplayOffer(hint);
  expect(out?.generation).toBe(3);
  expect(out?.remaining()).toBeGreaterThan(58000);
  expect(verifyBookingOffer).toHaveBeenCalledExactlyOnceWith({ bookingId: 'booking', bookingRequestId: 'request', offerId: '', generation: '3' });
  expect(state.rpc).not.toHaveBeenCalled();
});
