/** Pure decision core (no I/O). Live adapters: adapters.ts; entry: send-practice-notification/.
 * Staged only; never import into the app runtime.
 */
export interface PracticeRequest { practice_id: string; expires_at: number; device_token_sha256: string }
export interface OwnDevice {
  token: string;
  tokenSha256: string;
  status: string | null;
  platform: string | null;
}
export interface PracticeEligibility {
  approvalStatus?: string | null;
  requiresApproval?: boolean | null;
  isActive?: boolean | null;
  isBlocked?: boolean | null;
  blockedUntil?: string | null;
  deletedAt?: string | null;
}
export type PracticeEligibilityReason = 'approval_pending' | 'approval_rejected' | 'account_suspended' | 'account_blocked' | 'account_inactive' | 'account_unavailable';

/** Existing work-eligibility policy, with every unknown safety field refused. */
export function practiceEligibilityReason(worker: PracticeEligibility | null, now: number): PracticeEligibilityReason | null {
  if (!worker || worker.deletedAt !== null) return 'account_unavailable';
  if (worker.isBlocked === true) return 'account_blocked';
  if (worker.isBlocked !== false) return 'account_unavailable';
  if (worker.blockedUntil !== null) {
    if (typeof worker.blockedUntil !== 'string') return 'account_unavailable';
    const until = Date.parse(worker.blockedUntil);
    if (!Number.isFinite(until)) return 'account_unavailable';
    if (until > now) return 'account_blocked';
  }
  if (worker.isActive === false) return 'account_inactive';
  if (worker.isActive !== true) return 'account_unavailable';
  const status = worker.approvalStatus ?? 'pending_approval';
  if (status === 'rejected') return 'approval_rejected';
  if (status === 'suspended') return 'account_suspended';
  if (status === 'approved' || worker.requiresApproval === false) return null;
  return 'approval_pending';
}

export interface PracticeSenderAdapters {
  enabled: boolean;
  // Transport check: FCM validates auth + message but delivers nothing (validate_only).
  validateOnly?: boolean;
  now(): number;
  // Must call Supabase Auth getUser(jwt), not decode a JWT or trust an anon key.
  authenticate(): Promise<{ userId: string } | null>;
  // Fresh own-row approval/blocking state; null or a read failure refuses safely.
  eligibility(userId: string): Promise<PracticeEligibility | null>;
  // Resolve by verified user_id only; refuse missing/ambiguous links. No phone fallback.
  ownDevice(userId: string): Promise<OwnDevice | null>;
  // Read all active work statuses and unexpired pending offers; unknown => refuse.
  idle(userId: string): Promise<boolean>;
  // Durable atomic, user-scoped claim: one outstanding attempt per user, even
  // when a different practice_id is supplied. Never use a process-local Map.
  claim(userId: string, request: PracticeRequest): Promise<'new' | 'duplicate' | 'busy' | 'rate_limited'>;
  // Practice-only journal, not workers/booking_requests/booking_offer_events.
  record(userId: string, id: string, outcome: 'provider_accepted' | 'validated' | 'failed' | 'unknown'): Promise<void>;
  send(message: PracticeMessage): Promise<{ ok: boolean; status: number; body: string; messageId?: string }>;
}
export interface PracticeMessage {
  validate_only?: true;
  message: {
    token: string;
    android: { priority: 'HIGH'; ttl: string };
    // token_sha256 binds the push to the phone that prepared it; checked_at is the
    // server time of the last real-work check (receiver refuses stale ones).
    data: { type: 'PRACTICE_BOOKING'; practice_id: string; expires_at: string; token_sha256: string; checked_at: string };
  };
}
export interface SenderResult { status: number; body: { sent: boolean; practice_id?: string; reason?: string; provider_status?: number; details?: string } }
const refuse = (status: number, reason: string): SenderResult => ({ status, body: { sent: false, reason } });

export function parsePracticeRequest(value: unknown, now: number): PracticeRequest | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(k => !['practice_id', 'expires_at', 'device_token_sha256'].includes(k))) return null;
  if (typeof v.practice_id !== 'string' || !/^practice-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.practice_id)) return null;
  if (typeof v.expires_at !== 'number' || !Number.isSafeInteger(v.expires_at) || v.expires_at <= now || v.expires_at > now + 60000) return null;
  if (typeof v.device_token_sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(v.device_token_sha256)) return null;
  return { practice_id: v.practice_id, expires_at: v.expires_at, device_token_sha256: v.device_token_sha256 };
}

export async function preparePracticeSend(value: unknown, a: PracticeSenderAdapters): Promise<SenderResult> {
  if (!a.enabled) return refuse(503, 'approval_required');
  try {
    const session = await a.authenticate();
    if (!session?.userId) return refuse(401, 'login_required');
    const receivedAt = a.now();
    const request = parsePracticeRequest(value, receivedAt);
    if (!request) return refuse(400, 'invalid_request');
    let eligibility: PracticeEligibility | null;
    try { eligibility = await a.eligibility(session.userId); } catch { return refuse(503, 'eligibility_unavailable'); }
    if (!eligibility) return refuse(503, 'eligibility_unavailable');
    const eligibilityReason = practiceEligibilityReason(eligibility, receivedAt);
    if (eligibilityReason) return refuse(403, eligibilityReason);
    const device = await a.ownDevice(session.userId);
    if (!device?.token) return refuse(409, 'token_missing');
    if (device.status !== 'active') return refuse(409, 'token_invalid');
    if (device.platform !== 'android') return refuse(409, 'android_required');
    if (device.tokenSha256 !== request.device_token_sha256) return refuse(409, 'device_mismatch');
    if (!(await a.idle(session.userId))) return refuse(409, 'real_work_active');
    const claim = await a.claim(session.userId, request);
    // Unknown/duplicate is not proof of sending. Status lookup may return an
    // already-recorded provider acceptance later; this core never resends.
    if (claim !== 'new') return refuse(409, claim === 'duplicate' ? 'already_attempted' : claim === 'rate_limited' ? 'rate_limited' : 'attempt_in_progress');
    try {
      // Repeat immediately before provider submission. Receiver must also
      // recheck because real offers may arrive after this read.
      if (!(await a.idle(session.userId))) {
        await a.record(session.userId, request.practice_id, 'failed');
        return refuse(409, 'real_work_active');
      }
      let currentEligibility: PracticeEligibility | null;
      try { currentEligibility = await a.eligibility(session.userId); } catch {
        await a.record(session.userId, request.practice_id, 'failed');
        return refuse(503, 'eligibility_unavailable');
      }
      if (!currentEligibility) {
        await a.record(session.userId, request.practice_id, 'failed');
        return refuse(503, 'eligibility_unavailable');
      }
      const currentEligibilityReason = practiceEligibilityReason(currentEligibility, a.now());
      if (currentEligibilityReason) {
        await a.record(session.userId, request.practice_id, 'failed');
        return refuse(403, currentEligibilityReason);
      }
      const currentDevice = await a.ownDevice(session.userId);
      if (!currentDevice || currentDevice.token !== device.token || currentDevice.status !== 'active' || currentDevice.platform !== 'android') {
        await a.record(session.userId, request.practice_id, 'failed');
        return refuse(409, 'device_changed');
      }
      const checkedAt = a.now();
      const remaining = request.expires_at - checkedAt;
      if (remaining <= 0) {
        await a.record(session.userId, request.practice_id, 'failed');
        return refuse(410, 'expired');
      }
      const message: PracticeMessage = { message: {
        token: currentDevice.token,
        android: { priority: 'HIGH', ttl: `${Math.max(1, Math.min(60, Math.floor(remaining / 1000)))}s` },
        data: { type: 'PRACTICE_BOOKING', practice_id: request.practice_id, expires_at: String(request.expires_at), token_sha256: currentDevice.tokenSha256, checked_at: String(checkedAt) },
      } };
      if (a.validateOnly) message.validate_only = true;
      const result = await a.send(message);
      if (!result.ok) {
        await a.record(session.userId, request.practice_id, 'failed');
        return { status: result.status, body: { sent: false, reason: 'provider_failed', provider_status: result.status, details: result.body } };
      }
      if (!result.messageId) {
        await a.record(session.userId, request.practice_id, 'unknown');
        return refuse(502, 'provider_unconfirmed');
      }
      if (a.validateOnly) {
        await a.record(session.userId, request.practice_id, 'validated');
        return { status: 200, body: { sent: false, practice_id: request.practice_id, reason: 'validated_only' } };
      }
      await a.record(session.userId, request.practice_id, 'provider_accepted');
      return { status: 200, body: { sent: true, practice_id: request.practice_id } };
    } catch {
      // Network timeouts may occur after FCM accepted the request. Retain the
      // claim until expiry; no automatic retry of uncertain attempts.
      await a.record(session.userId, request.practice_id, 'unknown').catch(() => undefined);
      return refuse(503, 'delivery_unknown');
    }
  } catch {
    return refuse(503, 'safety_check_unavailable');
  }
}