/**
 * Customer cancellation handling (display-only).
 *
 * Push, native broadcast and postMessage signals ("bookingCancelledAlert") are
 * only HINTS. The pending offer is dismissed at once (Accept is server-checked
 * anyway), but the active booking, Start OTP alarms, busy lock and the
 * "Customer cancelled" message change only after this worker's own booking row
 * is re-read from the server and shows `cancelled`. The confirmed result is
 * announced once per account/cancellation event as "bookingCancellationConfirmed".
 *
 * Never writes bookings, availability, earnings or payouts.
 */
import { supabase } from "@/integrations/supabase/client";
import { dismissAlert } from "@/services/bookingAlertCoordinator";
import { releaseNativeBookingLock } from "@/lib/bookingEndRelease";
import { isActiveWorkStatus } from "@/lib/workSafety";
import { captureStartupScope } from "@/lib/startupSession";
import { boundedRead } from "@/lib/requestTimeout";
import { App as CapApp } from "@capacitor/app";

export const CANCELLATION_SIGNAL_EVENT = "bookingCancelledAlert";
export const CANCELLATION_CONFIRMED_EVENT = "bookingCancellationConfirmed";

export type CancellationKind = "before_start" | "after_start";
export type CancellationVerdict =
  | { kind: CancellationKind; byCustomer: boolean }
  | { kind: "reassigned" } | { kind: "completed" } | { kind: "active" } | { kind: "unknown" };

export interface CancellationRow {
  id?: string | null; status?: string | null; worker_id?: string | null;
  started_at?: string | null; otp_verified_at?: string | null; cancel_source?: string | null;
  scheduled_date?: string | null; scheduled_time?: string | null;
  started?: boolean; cancellation_event_id?: string; cancelled_at?: string; ownership_source?: string;
}
export interface CancellationDetail { bookingId: string; kind: CancellationKind; byCustomer: boolean; source: string; scheduledDate?: string | null; scheduledTime?: string | null; cancellationEventId?: string; accountId?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * cancel_source values Admin has CONFIRMED mean "the customer cancelled" (Admin 2026-12-09:
 * cancel_source=user). Any other value keeps the neutral "Booking cancelled" message.
 */
export const CONFIRMED_CUSTOMER_CANCEL_SOURCES: ReadonlySet<string> = new Set<string>(["user"]);
const STORE_KEY = "didi.cancellation.announced.v1";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Pure: what the server row says about a cancellation hint for this worker. */
export function classifyCancellation(row: CancellationRow | null | undefined, myWorkerId: string | null | undefined): CancellationVerdict {
  if (!row?.status || !myWorkerId) return { kind: "unknown" };
  if (row.worker_id !== myWorkerId) return { kind: "reassigned" };
  if (row.status === "completed") return { kind: "completed" };
  if (row.status === "cancelled") {
    const started = typeof row.started === "boolean" ? row.started : !!(row.started_at || row.otp_verified_at);
    return { kind: started ? "after_start" : "before_start", byCustomer: CONFIRMED_CUSTOMER_CANCEL_SOURCES.has((row.cancel_source ?? "").toLowerCase()) };
  }
  if (isActiveWorkStatus(row.status)) return { kind: "active" };
  return { kind: "unknown" };
}

function readAnnounced(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Record<string, number>;
    const now = Date.now();
    return Object.fromEntries(Object.entries(raw).filter(([, at]) => typeof at === "number" && now - at < TTL_MS));
  } catch { return {}; }
}
export function wasAnnounced(eventKey: string): boolean { return eventKey in readAnnounced(); }
function markAnnounced(bookingId: string) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...readAnnounced(), [bookingId]: Date.now() })); } catch { /* memory dedupe still applies */ }
}

const announcedNow = new Set<string>();
/** Announce a server-confirmed cancellation once per booking (survives restarts for 7 days). */
export function announceConfirmedCancellation(row: CancellationRow, myWorkerId: string, source: string, accountId = myWorkerId): boolean {
  const verdict = classifyCancellation(row, myWorkerId);
  if (!row.id || !row.cancellation_event_id || row.ownership_source !== "cancellation_snapshot" || (verdict.kind !== "before_start" && verdict.kind !== "after_start")) return false;
  releaseNativeBookingLock(row.id);
  const key = `${accountId}:${row.cancellation_event_id}`;
  if (announcedNow.has(key) || wasAnnounced(key)) return false;
  announcedNow.add(key);
  const detail: CancellationDetail = { bookingId: row.id, kind: verdict.kind, byCustomer: verdict.byCustomer, source, scheduledDate: row.scheduled_date, scheduledTime: row.scheduled_time, cancellationEventId: row.cancellation_event_id, accountId };
  window.dispatchEvent(new CustomEvent(CANCELLATION_CONFIRMED_EVENT, { detail }));
  return true;
}

async function myWorkerId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return null;
  const own = await supabase.from("workers").select("id").eq("user_id", uid).maybeSingle();
  if (own.error) throw own.error;
  if (own.data) return own.data.id;
  return null;
}

/** Only the authenticated Admin snapshot authorizes cancellation, never active table visibility. */
async function readBooking(bookingId: string): Promise<CancellationRow | null> {
  const { data, error } = await supabase.rpc("get_my_booking_cancellation" as never, { p_booking_id: bookingId } as never);
  if (error) throw error;
  return parseCancellationSnapshot(data, bookingId);
}
export function parseCancellationSnapshot(data: unknown, bookingId?: string): CancellationRow | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = data as CancellationRow;
  if (!row.id || !UUID.test(row.id) || (bookingId && row.id !== bookingId) || row.status !== "cancelled" ||
      !row.worker_id || !UUID.test(row.worker_id) || !row.cancellation_event_id || !UUID.test(row.cancellation_event_id) ||
      row.ownership_source !== "cancellation_snapshot" || typeof row.started !== "boolean" ||
      !row.cancelled_at || !Number.isFinite(Date.parse(row.cancelled_at))) return null;
  return row;
}
/** Persist only after the web screen mounted. Native marks its own consumed grant. */
export function markCancellationDisplayed(detail: CancellationDetail) {
  if (detail.accountId && detail.cancellationEventId) markAnnounced(`${detail.accountId}:${detail.cancellationEventId}`);
}
let recovering = false;
export async function recoverCancellations(): Promise<void> {
  if (recovering) return;
  recovering = true;
  try {
    const { data: auth } = await supabase.auth.getSession();
    const uid = auth.session?.user?.id;
    if (!uid) return;
    const scope = captureStartupScope(uid);
    const worker = await boundedRead(() => myWorkerId());
    const { data, error } = await boundedRead(() => supabase.rpc("get_my_booking_cancellations" as never,
      { p_since: new Date(Date.now() - TTL_MS).toISOString(), p_limit: 50 } as never));
    const { data: latest } = await supabase.auth.getSession();
    if (error || !worker || !scope.current() || latest.session?.user?.id !== uid || !Array.isArray(data as unknown)) return;
    // Oldest first: presentation must not silently replace a newer cancellation with an older one.
    for (const value of [...(data as unknown as unknown[])].reverse()) {
      const row = parseCancellationSnapshot(value);
      if (row) announceConfirmedCancellation(row, worker, "recovery", uid);
    }
  } catch { /* No confirmation: keep work unchanged and retry on the next genuine resume. */ }
  finally { recovering = false; }
}

const pending = new Map<string, string>();
const inFlight = new Set<string>();
const RETRY_MS = [2000, 5000, 15000];

/** Verify one hint against the server. Unconfirmed hints are retried on reconnect/resume. */
export async function verifyCancellationSignal(bookingId: string, source: string, attempt = 0): Promise<CancellationVerdict> {
  if (inFlight.has(bookingId)) return { kind: "unknown" };
  inFlight.add(bookingId);
  try {
    const { data: auth } = await supabase.auth.getSession();
    const uid = auth.session?.user?.id;
    if (!uid) { pending.delete(bookingId); return { kind: "unknown" }; }
    const scope = captureStartupScope(uid);
    const workerId = await boundedRead(() => myWorkerId());
    const row = await boundedRead(() => readBooking(bookingId));
    const { data: latest } = await supabase.auth.getSession();
    if (!scope.current() || latest.session?.user?.id !== uid) { pending.delete(bookingId); return { kind: "unknown" }; }
    const verdict = classifyCancellation(row, workerId);
    if (verdict.kind === "before_start" || verdict.kind === "after_start") {
      pending.delete(bookingId);
      announceConfirmedCancellation(row as CancellationRow, workerId as string, source, uid);
    } else {
      // Push can race the committed row. Retain the hint, never clear active work.
      pending.set(bookingId, source);
      const delay = RETRY_MS[attempt];
      if (delay !== undefined) setTimeout(() => { void verifyCancellationSignal(bookingId, source, attempt + 1); }, delay);
    }
    return verdict;
  } catch {
    pending.set(bookingId, source);
    const delay = RETRY_MS[attempt];
    if (delay !== undefined) setTimeout(() => { void verifyCancellationSignal(bookingId, source, attempt + 1); }, delay);
    return { kind: "unknown" };
  } finally {
    inFlight.delete(bookingId);
  }
}

/** Raw hint from push / native / postMessage. */
export function handleCancellationSignal(bookingId: unknown, source: string): void {
  if (typeof bookingId !== "string" || !UUID.test(bookingId)) return;
  try { dismissAlert(bookingId); } catch { /* offer UI only */ }
  void verifyCancellationSignal(bookingId, source);
}

let installed = false;
/** Install once at app start. Returns an uninstall function (tests). */
export function installCancellationHandling(): () => void {
  if (installed) return () => {};
  installed = true;
  const onSignal = (e: Event) => {
    const d = (e as CustomEvent<{ bookingId?: unknown; booking_id?: unknown; source?: string }>).detail;
    handleCancellationSignal(d?.bookingId ?? d?.booking_id, d?.source ?? "signal");
  };
  const retry = () => { for (const [id, src] of pending) void verifyCancellationSignal(id, `${src}:retry`); void recoverCancellations(); };
  const visible = () => { if (document.visibilityState === "visible") retry(); };
  window.addEventListener(CANCELLATION_SIGNAL_EVENT, onSignal);
  window.addEventListener("online", retry);
  document.addEventListener("visibilitychange", visible);
  const resume = CapApp.addListener("resume", retry);
  retry();
  return () => {
    installed = false;
    void resume.then(h => h.remove()).catch(() => {});
    window.removeEventListener(CANCELLATION_SIGNAL_EVENT, onSignal);
    window.removeEventListener("online", retry);
    document.removeEventListener("visibilitychange", visible);
  };
}

/** Test helper. */
export function __resetCancellationState() { announcedNow.clear(); pending.clear(); inFlight.clear(); try { localStorage.removeItem(STORE_KEY); } catch { /* */ } }
