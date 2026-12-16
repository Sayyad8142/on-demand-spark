import { createDiagnosticHandler } from './handler.ts';
const B = '11111111-1111-4111-8111-111111111111', R = '22222222-2222-4222-8222-222222222222';
const equal = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`Expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
function fixture(authorized = true, ownOffer = true) {
  const calls: any[] = [];
  const handler = createDiagnosticHandler({
    authorize: async () => authorized ? { ok: true, userId: 'verified-user', worker: { id: 'verified-worker' }, serviceClient: {} } : { ok: false, status: 401, error: 'Unauthorized' },
    resolveOffer: async (identity, body) => { calls.push(['lookup', identity.worker.id, body.booking_id, body.booking_request_id]); return ownOffer ? { bookingId: B, requestId: R } : null; },
    save: async (identity, body) => { calls.push(['save', identity.userId, identity.worker.id, body]); return { id: 'diagnostic' }; },
  });
  return { handler, calls };
}
const request = (body: unknown, method = 'POST') => new Request('https://fixture.invalid', { method, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) });
Deno.test('anonymous caller cannot lookup or save diagnostics', async () => { const f = fixture(false); equal((await f.handler(request({ reason: 'test', booking_id: B }))).status, 401); equal(f.calls, []); });
Deno.test('own offer succeeds and supplied worker identity is ignored', async () => { const f = fixture(); equal((await f.handler(request({ reason: 'fcm_ack_timeout_native', booking_id: B, worker_id: 'someone-else', user_id: 'someone-else' }))).status, 200); equal(f.calls[1].slice(0, 3), ['save', 'verified-user', 'verified-worker']); equal(f.calls[1][3].booking_request_id, R); });
Deno.test('another workers offer cannot be attributed to the caller', async () => { const f = fixture(true, false); equal((await f.handler(request({ reason: 'test', booking_id: B, booking_request_id: R }))).status, 403); equal(f.calls.length, 1); });
Deno.test('invalid offer identifiers fail before any offer lookup', async () => { const f = fixture(); equal((await f.handler(request({ reason: 'test', booking_id: 'not-a-uuid' }))).status, 400); equal(f.calls, []); });
Deno.test('legacy own-worker global device report remains supported', async () => { const f = fixture(); equal((await f.handler(request({ reason: 'post_boot_verification_failed', worker_id: 'legacy' }))).status, 200); equal(f.calls[0][0], 'save'); });
Deno.test('credential metadata is removed and status booleans retained', async () => { const f = fixture(); await f.handler(request({ reason: 'test', extra: { access_token: 'never-persist', source: 'native', network_online: false } })); equal(f.calls[0][3].extra, { source: 'native', network_online: false }); });
Deno.test('legacy nested permission and failure snapshots remain supported', async () => { const f = fixture(); await f.handler(request({ reason: 'test', extra: { failures: ['push_unhealthy'], previous: { notification: 'granted', session_token: 'never-persist' }, current: { notification: 'denied' } } })); equal(f.calls[0][3].extra, { failures: ['push_unhealthy'], previous: { notification: 'granted' }, current: { notification: 'denied' } }); });
Deno.test('oversized metadata is refused', async () => { const f = fixture(); equal((await f.handler(request({ reason: 'test', extra: Object.fromEntries(Array.from({ length: 31 }, (_, i) => [`k${i}`, i])) }))).status, 400); equal(f.calls, []); });
Deno.test('preflight is allowed and unsupported methods perform no writes', async () => { const f = fixture(); equal((await f.handler(request(null, 'OPTIONS'))).status, 200); equal((await f.handler(request(null, 'GET'))).status, 405); equal(f.calls, []); });