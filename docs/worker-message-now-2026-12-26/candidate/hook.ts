/** ISOLATED CANDIDATE ONLY. Not imported by the app; no Deno.serve or deployment entry. */
export type HookEvent = { user: { id: string; phone: string }; sms: { otp: string } };
export type Outcome = 'accepted' | 'rejected' | 'unknown';
export type Receipt = 'new' | 'accepted' | 'pending' | 'rejected' | 'unknown';
/** Production must supply durable atomic claims. In-memory mocks are ONLY for offline tests. */
export interface Receipts {
  claim(id: string): Promise<Receipt>;
  finish(id: string, result: Outcome): Promise<void>;
}
export interface CandidateConfig {
  enabled: boolean;
  accountConfirmed: boolean;
  pricingConfirmed: boolean;
  dltConfirmed: boolean;
  projectScopeConfirmed: boolean;
  testPhones: ReadonlySet<string>;
}
export interface Dependencies {
  verify(payload: string, headers: Record<string, string>): unknown;
  config: CandidateConfig;
  receipts?: Receipts;
  send(event: HookEvent): Promise<Outcome>;
}
function answer(status: number, message?: string): Response {
  return new Response(JSON.stringify(message ? { error: { http_code: status, message } } : {}), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
function parseEvent(raw: unknown): HookEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Partial<HookEvent>;
  if (!v.user || !v.sms || typeof v.user.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.user.id) ||
      typeof v.user.phone !== 'string' || !/^\+91[6-9][0-9]{9}$/.test(v.user.phone) ||
      typeof v.sms.otp !== 'string' || !/^\d{6}$/.test(v.sms.otp)) return null;
  return { user: { id: v.user.id, phone: v.user.phone }, sms: { otp: v.sms.otp } };
}
export function createCandidateHook(d: Dependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return answer(405, 'Method not allowed');
    const size = Number(req.headers.get('content-length'));
    if (Number.isFinite(size) && size > 8192) return answer(413, 'Request too large');
    let payload: string;
    try { payload = await req.text(); } catch { return answer(400, 'Invalid request'); }
    if (new TextEncoder().encode(payload).length > 8192) return answer(413, 'Request too large');
    const headers = Object.fromEntries(req.headers.entries());
    // Verify the untouched body BEFORE parsing, inspecting metadata, claiming or provider use.
    let verified: unknown;
    try { verified = d.verify(payload, headers); } catch { return answer(401, 'Invalid hook signature'); }
    const id = headers['webhook-id'];
    // The library verifies timestamps; enforce strictly numeric headers as well.
    if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id) || !/^\d{1,12}$/.test(headers['webhook-timestamp'] ?? '')) {
      return answer(400, 'Invalid hook envelope');
    }
    const event = parseEvent(verified);
    if (!event) return answer(400, 'Invalid SMS hook payload');
    const c = d.config;
    if (!c.enabled || !c.accountConfirmed || !c.pricingConfirmed || !c.dltConfirmed || !c.projectScopeConfirmed) {
      return answer(403, 'SMS candidate is not approved');
    }
    // This candidate intentionally cannot send to general production users.
    if (!c.testPhones.has(event.user.phone)) return answer(403, 'Not an approved test number');
    if (!d.receipts) return answer(503, 'Durable receipt storage required');
    let receipt: Receipt;
    try { receipt = await d.receipts.claim(id); } catch { return answer(503, 'SMS receipt unavailable'); }
    if (receipt === 'accepted') return answer(200); // Auth hook retry after a confirmed provider acceptance.
    if (receipt !== 'new') return answer(409, 'SMS outcome unavailable; do not resend this event');
    let outcome: Outcome;
    try { outcome = await d.send(event); } catch { outcome = 'unknown'; }
    try { await d.receipts.finish(id, outcome); } catch {
      // Keep the atomic claim as pending: never send again after an uncertain storage write.
      return answer(503, 'SMS outcome unavailable');
    }
    if (outcome === 'accepted') return answer(200);
    // Supabase Auth's original OTP remains the only credential. No backup or generated code.
    return answer(502, outcome === 'rejected' ? 'SMS provider rejected request' : 'SMS outcome unavailable');
  };
}
