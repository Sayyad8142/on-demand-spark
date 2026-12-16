/**
 * Booking delivery ACK helper.
 *
 * Fire-and-forget calls to the `ack-booking-delivery` edge function so the
 * server can record exactly when each alert reached the worker:
 *
 *   - push_received: the FCM data payload arrived on this device
 *   - popup_shown:   the booking popup actually rendered on screen
 *   - worker_seen:   the worker visibly opened/saw the booking card
 *
 * Idempotent on both sides: the server only writes the timestamp the first
 * time, and we cache acked (booking_id + event) pairs in memory to avoid
 * spamming the network.
 *
 * Phase 1C — signed acknowledgment tokens:
 * The backend (Admin Panel `docs/ack-fix/phase1b`) mints a short-lived,
 * offer-bound HMAC token per push and puts it in the FCM data payload as
 * `ack_token`. The Worker App echoes the token UNCHANGED back to
 * ack-booking-delivery so background / expired-session devices can prove
 * delivery without a live Supabase session. Rules enforced here:
 *   - the token is never generated or modified on the client,
 *   - the token is never logged or sent to analytics,
 *   - HTTP 400/401/403 responses are never treated as a successful ACK.
 */

import { supabase } from "@/integrations/supabase/client";
import { getInstalledVersionSync } from "@/lib/installedVersion";
import { Capacitor } from "@capacitor/core";
import { numericOfferGeneration, tokenOfferGeneration, recallOfferGeneration, clearOfferObservations } from "./offerObservation";


export type AckEvent =
  | "push_received"
  | "popup_shown"
  | "worker_seen"
  // Worker interactions — logged only, never change dispatch/assignment.
  | "accept_tapped"
  | "reject_tapped"
  | "offer_expired"
  | "offer_dismissed";

const appState = () =>
  typeof document !== "undefined" ? (document.visibilityState === "visible" ? "foreground" : "background") : "unknown";

const acked = new Set<string>();
const key = (id: string, ev: AckEvent) => `${id}::${ev}`;
const WORKER_ID_CACHE_KEY = "didi_worker_id";
let cachedWorkerId: string | null = null;

// ─────────────────────────────────────────────────────────────────────────────
// Signed ACK token handling (Phase 1C)
// ─────────────────────────────────────────────────────────────────────────────

/** Backend contract: the FCM data key is `ack_token` (Admin Panel phase1b). */
export const ACK_TOKEN_PAYLOAD_KEY = "ack_token";
/** Body key the ack-booking-delivery edge function reads. */
export const ACK_TOKEN_BODY_KEY = "ack_token";
/** Defensive cap — the backend rejects tokens longer than 2048 chars. */
export const ACK_TOKEN_MAX_LEN = 2048;

/** Returns the token only if it looks intact; never trims/re-encodes the value. */
export function normalizeAckToken(v: unknown): string | null {
  if (typeof v !== "string") return null;
  if (!v || v.length > ACK_TOKEN_MAX_LEN || v !== v.trim()) return null;
  return v;
}

/** Extracts `ack_token` (plus the camelCase alias) from an FCM data payload. */
export function extractAckToken(data: Record<string, unknown> | undefined | null): string | null {
  if (!data) return null;
  return normalizeAckToken(data[ACK_TOKEN_PAYLOAD_KEY]) ?? normalizeAckToken(data.ackToken);
}

// Token registry. Exact offers are keyed by booking_request_id (preferred).
// Callers that only know a booking id (Accept/Reject/worker_seen) go through a
// single alias that points at the CURRENT offer for that booking; a newer offer
// replaces it and clearing an offer removes it. Memory-only; never logged.
interface RememberedToken {
  bookingId?: string;
  bookingRequestId?: string;
  token: string;
  rememberedAt: number;
}
const rememberedTokens = new Map<string, RememberedToken>(); // exact key -> entry
const bookingAlias = new Map<string, string>(); // booking id -> exact key of current offer
const MAX_REMEMBERED_TOKENS = 40;
const REMEMBERED_TOKEN_TTL_MS = 30 * 60 * 1000;

const tokenKeyOf = (bookingId?: string, bookingRequestId?: string) =>
  bookingRequestId ? `r:${bookingRequestId}` : bookingId ? `b:${bookingId}` : "";

/** Client-only expiry read (epoch ms) used to stop retries/reuse; server stays authoritative. */
export function ackTokenExpiryMs(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const exp = Number(JSON.parse(atob(b64 + "===".slice((b64.length + 3) % 4))).exp);
    return Number.isFinite(exp) && exp > 0 ? exp * 1000 : null;
  } catch { return null; }
}

function isUsable(e: RememberedToken, now = Date.now()) {
  if (now - e.rememberedAt > REMEMBERED_TOKEN_TTL_MS) return false;
  const exp = ackTokenExpiryMs(e.token);
  return exp == null || now < exp;
}

/** Stores the signed token an FCM push carried, keyed by offer id. */
export function rememberAckToken(args: { bookingId?: string; bookingRequestId?: string; ackToken?: string | null }) {
  const token = normalizeAckToken(args.ackToken);
  if (!token) return;
  const k = tokenKeyOf(args.bookingId, args.bookingRequestId);
  if (!k) return;
  if (rememberedTokens.size >= MAX_REMEMBERED_TOKENS) {
    const oldest = rememberedTokens.keys().next().value;
    if (oldest) rememberedTokens.delete(oldest);
  }
  rememberedTokens.set(k, { bookingId: args.bookingId, bookingRequestId: args.bookingRequestId, token, rememberedAt: Date.now() });
  if (args.bookingId) bookingAlias.set(args.bookingId, k); // newest offer wins
}

/** Removes an offer's token and any alias pointing at it (offer cleared/reassigned). */
export function forgetAckToken(bookingId?: string, bookingRequestId?: string) {
  const k = bookingRequestId ? tokenKeyOf(undefined, bookingRequestId) : bookingId ? bookingAlias.get(bookingId) : undefined;
  if (k) rememberedTokens.delete(k);
  if (bookingId) {
    const aliased = bookingAlias.get(bookingId);
    if (!bookingRequestId || aliased === k) {
      if (aliased) rememberedTokens.delete(aliased);
      bookingAlias.delete(bookingId);
    }
  }
}

/** Looks up a token: exact request id first; booking-id alias only when no request id is given. */
export function recallAckToken(bookingId?: string, bookingRequestId?: string): string | null {
  const k = bookingRequestId
    ? tokenKeyOf(undefined, bookingRequestId)
    : bookingId ? (bookingAlias.get(bookingId) ?? tokenKeyOf(bookingId)) : "";
  if (!k) return null;
  const hit = rememberedTokens.get(k);
  if (!hit) return null;
  // A request id that belongs to a different booking never resolves.
  if (bookingId && hit.bookingId && hit.bookingId !== bookingId) return null;
  if (!isUsable(hit)) {
    rememberedTokens.delete(k);
    return null;
  }
  return hit.token;
}

/**
 * Pure body builder for the ack-booking-delivery edge function.
 * Exposed for offline contract tests against the backend reference handler.
 */
export function buildAckBody(args: {
  bookingId?: string;
  bookingRequestId?: string;
  workerId?: string | null;
  event: AckEvent;
  appState?: string;
  appVersion?: string;
  ackToken?: string | null;
  deviceInfo?: Record<string, unknown>;
  clientEventAt?: string;
  offerGeneration?: number;
}): Record<string, unknown> {
  const token = normalizeAckToken(args.ackToken);
  return {
    booking_id: args.bookingId,
    booking_request_id: args.bookingRequestId,
    ...(args.workerId ? { worker_id: args.workerId } : {}),
    event_type: args.event,
    ...(args.clientEventAt ? { client_event_at: args.clientEventAt } : {}),
    ...(numericOfferGeneration(args.offerGeneration) !== undefined ? { offer_generation: args.offerGeneration } : {}),
    app_state: args.appState ?? appState(),
    app_version: args.appVersion ?? getInstalledVersionSync().version,
    ...(token ? { [ACK_TOKEN_BODY_KEY]: token } : {}),
    device_info: args.deviceInfo ?? {
      platform: Capacitor.getPlatform(),
      native: Capacitor.isNativePlatform(),
      source: "webview",
      app_build: getInstalledVersionSync().build,
    },
  };
}

/**
 * Legacy receiver compatibility. The ack-booking-delivery build live in
 * production (probed 2026-10-21) only accepts event_type "received" |
 * "opened" and requires booking_id + worker_id; every current event name is
 * answered with 400, so no device confirmation has been recorded since
 * 2026-10-14. Only the three delivery events have a legacy meaning;
 * interaction events (accept/reject taps, expiry) have none and are never
 * re-sent. The newer receiver maps these aliases too.
 */
export const LEGACY_ACK_EVENT: Partial<Record<string, "received" | "opened">> = {
  push_received: "received",
  popup_shown: "opened",
  worker_seen: "opened",
};

export function buildLegacyAckBody(args: {
  bookingId?: string;
  workerId?: string | null;
  event: string;
  appVersion?: string;
}): Record<string, unknown> | null {
  const legacy = LEGACY_ACK_EVENT[args.event];
  if (!legacy || !args.bookingId || !args.workerId) return null;
  return {
    booking_id: args.bookingId,
    worker_id: args.workerId,
    event_type: legacy,
    app_version: args.appVersion ?? getInstalledVersionSync().version,
  };
}

/** HTTP status from a supabase-js FunctionsHttpError, if present. */
export function ackErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const context = (error as { context?: unknown }).context;
  if (!context || typeof context !== "object") return null;
  const status = (context as { status?: unknown }).status;
  return typeof status === "number" ? status : null;
}

async function getWorkerId(): Promise<string | null> {
  if (cachedWorkerId) return cachedWorkerId;

  try {
    const stored = localStorage.getItem(WORKER_ID_CACHE_KEY);
    if (stored) {
      cachedWorkerId = stored;
      return stored;
    }
  } catch { /* storage unavailable */ }

  // getSession() reads local storage (works offline / expired-network paths);
  // getUser() is only a fallback because it needs a live network call.
  let uid: string | undefined;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    uid = session?.user?.id;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
  } catch { /* ignore */ }

  if (!uid) return null;

  // Worker ID resolution pattern: user_id = uid OR id = uid
  const { data: worker, error: workerError } = await supabase
    .from("workers")
    .select("id")
    .or(`user_id.eq.${uid},id.eq.${uid}`)
    .maybeSingle();

  if (workerError || !worker?.id) {
    console.warn("[ACK] worker_id lookup failed", workerError?.message);
    return null;
  }

  cachedWorkerId = worker.id;
  try { localStorage.setItem(WORKER_ID_CACHE_KEY, worker.id); } catch { /* ignore */ }
  return cachedWorkerId;
}



interface AckArgs {
  bookingId?: string;
  bookingRequestId?: string;
  event: AckEvent | "booking_seen";
  /** Signed acknowledgment token from the FCM payload — echoed unchanged. */
  ackToken?: string | null;
  /** Authoritative server deadline; distinguishes a reopened same-request offer. */
  timeoutAt?: string;
  /** Original observation, preserved unchanged through retries; not trusted server time. */
  clientEventAt?: string;
  offerGeneration?: number;
  observedAppState?: string;
  observedAppVersion?: string;
  /** Freeze token resolution at observation time; replay must not adopt a later offer token. */
  tokenCaptured?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Authenticated-session fallback (build 102+)
// The live receiver accepts EITHER a signed ack_token OR a verified worker
// login (Supabase session JWT in `Authorization: Bearer`, which supabase-js
// attaches automatically). The receiver must derive the worker from that
// login; worker_id is deliberately NOT sent on the fallback request.
// ─────────────────────────────────────────────────────────────────────────────

/** Only delivery confirmations may use the fallback; taps are never re-sent. */
export const SESSION_FALLBACK_EVENTS: ReadonlySet<string> = new Set(["push_received", "popup_shown", "worker_seen"]);

/**
 * Pure: should a refused token ACK be retried once with the worker login?
 * Only HTTP 401 (`invalid_or_expired_ack_token`) qualifies. HTTP 403
 * (`token_offer_mismatch`, `worker_mismatch`, `worker_unresolved`) is a final
 * identity answer and is never retried with another credential.
 */
export function sessionFallbackAllowed(args: { event: string; status: number | null; sentToken: boolean }): boolean {
  return args.sentToken && args.status === 401 && SESSION_FALLBACK_EVENTS.has(args.event);
}

/** Pure: the session fallback body is the primary body with `ack_token` removed (ids, event, timestamps kept). */
export function sessionFallbackBody(primary: Record<string, unknown>): Record<string, unknown> {
  const { [ACK_TOKEN_BODY_KEY]: _dropped, worker_id: _noWorker, ...rest } = primary;
  return rest;
}

/** Durable queue: a stored observation is replayed at most this many times. */
export const MAX_PENDING_ACK_ATTEMPTS = 6;

/** Pure: JWT usable if its `exp` is more than `skewMs` in the future. */
export function jwtUsable(jwt: string | null | undefined, nowMs = Date.now(), skewMs = 30_000): boolean {
  if (!jwt) return false;
  const exp = ackTokenExpiryMs(jwt);
  return exp != null && exp - skewMs > nowMs;
}

/** Ensures a current worker session; refreshes when near expiry. Never logs tokens. */
async function ensureFreshSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const s = data?.session;
    if (!s?.access_token) return false;
    if (jwtUsable(s.access_token)) return true;
    const refresh = supabase.auth.refreshSession.bind(supabase.auth);
    const { data: r, error } = await refresh();
    return !error && jwtUsable(r?.session?.access_token);
  } catch {
    return false;
  }
}

/** Canonical event names; `booking_seen` is an accepted alias of `worker_seen`. */
export function canonicalAckEvent(event: string): AckEvent {
  return (event === "booking_seen" ? "worker_seen" : event) as AckEvent;
}

interface PendingAck extends AckArgs { queuedAt: number; attempts?: number }
const PENDING_ACK_KEY = "didi_pending_booking_acks_v1";
const MAX_PENDING_ACKS = 100;
const MAX_PENDING_AGE_MS = 24 * 60 * 60 * 1000;
const inFlight = new Set<string>();
let accountEpoch = 0;

function ackIdentity(args: AckArgs, event: AckEvent): string {
  const tokenExpiry = args.ackToken ? ackTokenExpiryMs(args.ackToken) : null;
  const parsed = args.timeoutAt ? Date.parse(args.timeoutAt) : NaN;
  const deadline = Number.isFinite(parsed) ? parsed : tokenExpiry ?? 0;
  return key(`${args.bookingRequestId ?? args.bookingId ?? "?"}:${args.offerGeneration ?? "unknown"}:${deadline}`, event);
}

function readPendingAcks(): PendingAck[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_ACK_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((p) => p && Date.now() - Number(p.queuedAt) >= 0 && Date.now() - Number(p.queuedAt) < MAX_PENDING_AGE_MS) : [];
  } catch { return []; }
}
function writePendingAcks(items: PendingAck[]) {
  try { localStorage.setItem(PENDING_ACK_KEY, JSON.stringify(items.slice(-MAX_PENDING_ACKS))); } catch { /* bounded best-effort storage */ }
}
/** Records one more send attempt; returns false (and drops it) once the cap is reached. */
function upsertPendingAck(args: AckArgs, event: AckEvent): boolean {
  const identity = ackIdentity(args, event);
  const all = readPendingAcks();
  const prior = all.find((p) => ackIdentity(p, canonicalAckEvent(p.event)) === identity);
  const items = all.filter((p) => p !== prior);
  const attempts = (prior?.attempts ?? 0) + 1;
  if (attempts > MAX_PENDING_ACK_ATTEMPTS) { writePendingAcks(items); return false; }
  items.push({ ...args, ...prior, event, queuedAt: prior?.queuedAt ?? Date.now(), attempts });
  writePendingAcks(items);
  return true;
}
function removePendingAck(args: AckArgs, event: AckEvent) {
  const identity = ackIdentity(args, event);
  writePendingAcks(readPendingAcks().filter((p) => ackIdentity(p, canonicalAckEvent(p.event)) !== identity));
}

type AckOutcome = "recorded" | "retry" | "terminal";
function responseOutcome(response: { data: unknown; error: unknown }): AckOutcome {
  const data = response.data && typeof response.data === "object" ? response.data as { skipped?: unknown; reason?: unknown; ok?: unknown; logged?: unknown; stale_generation?: unknown; applied?: unknown } : null;
  if (!response.error) {
    return data?.skipped === true || data?.reason === "request_not_found" || data?.ok === false || data?.logged === false || data?.stale_generation === true || data?.applied === false ? "terminal" : "recorded";
  }
  const status = ackErrorStatus(response.error);
  return status == null || status === 408 || status === 429 || status >= 500 ? "retry" : "terminal";
}

async function performAck(args: AckArgs, event: AckEvent): Promise<AckOutcome> {
  const suppliedToken = normalizeAckToken(args.ackToken) ?? (args.tokenCaptured ? null : recallAckToken(args.bookingId, args.bookingRequestId));
  const tokenExpiry = suppliedToken ? ackTokenExpiryMs(suppliedToken) : null;
  const token = suppliedToken && (tokenExpiry == null || tokenExpiry > Date.now()) ? suppliedToken : null;
  if (!token && !SESSION_FALLBACK_EVENTS.has(event)) return "terminal";
  if (!token && !(await ensureFreshSession())) return "retry";

  // Signed tokens need no worker lookup. Session requests never send a phone-claimed worker_id.
  const primaryBody = buildAckBody({ ...args, workerId: null, event, ackToken: token, appState: args.observedAppState, appVersion: args.observedAppVersion });
  const primary = await supabase.functions.invoke("ack-booking-delivery", { body: primaryBody });
  let outcome = responseOutcome(primary);
  if (outcome === "recorded") return outcome;

  if (primary.error && sessionFallbackAllowed({ event, status: ackErrorStatus(primary.error), sentToken: !!token })) {
    if (!(await ensureFreshSession())) return "retry";
    const fallback = await supabase.functions.invoke("ack-booking-delivery", {
      body: sessionFallbackBody(primaryBody),
    });
    outcome = responseOutcome(fallback);
    if (outcome === "recorded") {
      console.log(`[ACK] ${event} ok (session fallback)`);
      return outcome;
    }
    return outcome;
  }

  // Legacy event-name compatibility remains session-attached; worker_id is only a validated hint.
  if (primary.error && ackErrorStatus(primary.error) === 400 && args.offerGeneration === undefined) {
    const workerId = await getWorkerId();
    const legacyBody = buildLegacyAckBody({ bookingId: args.bookingId, workerId, event });
    if (legacyBody) return responseOutcome(await supabase.functions.invoke("ack-booking-delivery", { body: legacyBody }));
  }
  return outcome;
}

export async function ackBookingDelivery(args: AckArgs): Promise<void> {
  const epoch = accountEpoch;
  const event = canonicalAckEvent(args.event);
  if (!args.bookingId && !args.bookingRequestId) return;
  const token = normalizeAckToken(args.ackToken) ?? (args.tokenCaptured ? null : recallAckToken(args.bookingId, args.bookingRequestId));
  const normalized = { ...args, event, ackToken: token, tokenCaptured: true,
    clientEventAt: args.clientEventAt ?? new Date().toISOString(),
    offerGeneration: numericOfferGeneration(args.offerGeneration) ?? tokenOfferGeneration(token) ?? (args.tokenCaptured ? undefined : recallOfferGeneration(args.bookingRequestId, args.timeoutAt)),
    observedAppState: args.observedAppState ?? appState(),
    observedAppVersion: args.observedAppVersion ?? getInstalledVersionSync().version,
  };
  const cacheKey = ackIdentity(normalized, event);
  if (acked.has(cacheKey) || inFlight.has(cacheKey)) return;

  // Persist observed evidence before transport; retryable outcomes remain queued.
  if (!upsertPendingAck(normalized, event)) {
    console.warn(`[ACK] ${event} dropped after ${MAX_PENDING_ACK_ATTEMPTS} attempts`);
    return;
  }
  inFlight.add(cacheKey);
  try {
    const original = readPendingAcks().find(p => ackIdentity(p, canonicalAckEvent(p.event)) === cacheKey) ?? normalized;
    const outcome = await performAck(original, event);
    if (epoch !== accountEpoch) return;
    if (outcome === "recorded") {
      if (acked.size >= 500) acked.delete(acked.values().next().value);
      acked.add(cacheKey);
      removePendingAck(normalized, event);
      console.log(`[ACK] ${event} ok`);
    } else if (outcome === "terminal") {
      removePendingAck(normalized, event);
      console.warn(`[ACK] ${event} not recorded (terminal response)`);
    }
  } catch {
    // Network/adapter failures stay in the durable queue without logging credentials.
  } finally {
    inFlight.delete(cacheKey);
  }
}

let flushingAcks = false;
/** Replays durable observations after reconnect/resume. Never blocks booking actions. */
export async function flushPendingAcks(): Promise<void> {
  if (flushingAcks) return;
  flushingAcks = true;
  try {
    for (const pending of readPendingAcks()) await ackBookingDelivery(pending);
  } finally {
    flushingAcks = false;
  }
}

export function pendingAckCount(): number { return readPendingAcks().length; }

if (typeof window !== "undefined") {
  window.addEventListener("online", () => { void flushPendingAcks(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void flushPendingAcks();
  });
}

/** Reset the in-memory cache (e.g. on logout or test) */
export function resetAckCache() {
  accountEpoch += 1;
  clearOfferObservations();
  acked.clear();
  rememberedTokens.clear();
  bookingAlias.clear();
  cachedWorkerId = null;
  inFlight.clear();
  try { localStorage.removeItem(WORKER_ID_CACHE_KEY); localStorage.removeItem(PENDING_ACK_KEY); } catch { /* ignore */ }
}
