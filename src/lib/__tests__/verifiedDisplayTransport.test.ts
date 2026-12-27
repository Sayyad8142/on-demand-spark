import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ session: { access_token: 'synthetic-jwt', user: { id: 'own-login' } } as any }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: state.session } }) } } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } }));
import { verifyDisplayOffer } from '../verifiedDisplayOffer';
const server = Date.parse('2026-12-27T08:00:00Z');
const hint = { bookingId: 'booking', bookingRequestId: 'request', diagnosticOfferGeneration: 3 };
const row = { id: 'request', booking_id: 'booking', status: 'pending', timeout_at: new Date(server + 60_000).toISOString(), offer_generation: 3,
  bookings: { id: 'booking', status: 'pending', worker_id: null, booking_type: 'instant', prealert_sent: false } };
beforeEach(() => { vi.stubGlobal('AbortSignal', { timeout: () => new AbortController().signal }); state.session = { access_token: 'synthetic-jwt', user: { id: 'own-login' } }; });
afterEach(() => vi.unstubAllGlobals());
it('exact own authenticated snapshot is read once and a forged phone clock cannot authorize expiry', async () => {
  const fetcher = vi.fn(async () => new Response(JSON.stringify([row]), { headers: { Date: new Date(server).toUTCString() } }));
  vi.stubGlobal('fetch', fetcher);
  const out = await verifyDisplayOffer(hint);
  expect(out?.remaining()).toBeGreaterThan(58_000);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, options] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  expect(new URL(url).searchParams.get('id')).toBe('eq.request');
  expect(new URL(url).searchParams.get('booking_id')).toBe('eq.booking');
  expect(options.headers).toEqual(expect.objectContaining({ Authorization: 'Bearer synthetic-jwt' }));
});
it('missing readable server Date fails closed, never invents a local window', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([row]))));
  expect(await verifyDisplayOffer(hint)).toBeNull();
});
it('network failure remains retryable without a cached success', async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(new Response(JSON.stringify([row]), { headers: { Date: new Date(server).toUTCString() } }));
  vi.stubGlobal('fetch', fetcher);
  expect(await verifyDisplayOffer(hint)).toBeNull();
  expect((await verifyDisplayOffer(hint))?.remaining()).toBeGreaterThan(0);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it('account change during response cannot authorize old-account display', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => {
    state.session = { access_token: 'other-synthetic-jwt', user: { id: 'other-login' } };
    return new Response(JSON.stringify([row]), { headers: { Date: new Date(server).toUTCString() } });
  }));
  expect(await verifyDisplayOffer(hint)).toBeNull();
});