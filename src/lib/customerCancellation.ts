/**
 * Customer cancellation handling (display-only).
 *
 * Push, native broadcast and postMessage signals ("bookingCancelledAlert") are
 * only HINTS. The pending offer is dismissed at once (Accept is server-checked
 * anyway), but the active booking, Start OTP alarms, busy lock and the
 * "Customer cancelled" message change only after this worker's own booking row
 * is re-read from the server and shows `cancelled`. The confirmed result is
 * announced once per booking as "bookingCancellationConfirmed".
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
}
export interface CancellationDetail { bookingId: string; kind: CancellationKind; byCustomer: boolean; source: string; scheduledDate?: string | null; scheduledTime?: string | null }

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
    const started = !!(row.started_at || row.otp_verified_at);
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
export function wasAnnounced(bookingId: string): boolean { return bookingId in readAnnounced(); }
function markAnnounced(bookingId: string) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...readAnnounced(), [bookingId]: Date.now() })); } catch { /* memory dedupe still applies */ }
}

const announcedNow = new Set<string>();
/** Announce a server-confirmed cancellation once per booking (survives restarts for 7 days). */
export function announceConfirmedCancellation(row: CancellationRow, myWorkerId: string, source: string): boolean {
  const verdict = classifyCancellation(row, myWorkerId);
  if (!row.id || (verdict.kind !== "before_start" && verdict.kind !== "after_start")) return false;
  releaseNativeBookingLock(row.id);
  if (announcedNow.has(row.id) || wasAnnounced(row.id)) return false;
  announcedNow.add(row.id);
  markAnnounced(row.id);
  const detail: CancellationDetail = { bookingId: row.id, kind: verdict.kind, byCustomer: verdict.byCustomer, source, scheduledDate: row.scheduled_date, scheduledTime: row.scheduled_time };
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
  const legacy = await supabase.from("workers").select("id").eq("id", uid).maybeSingle();
  if (legacy.error) throw legacy.error;
  return legacy.data?.id ?? null;
}

async function readBooking(bookingId: string): Promise<CancellationRow | null> {
  const { data, error } = await supabase.from("bookings")
    .select("id,status,worker_id,started_at,otp_verified_at,cancel_source,scheduled_date,scheduled_time").eq("id", bookingId).maybeSingle();
  if (error) throw error;
  return data;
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
      announceConfirmedCancellation(row as CancellationRow, workerId as string, source);
    } else if (verdict.kind === "reassigned" && workerId) {
      pending.delete(bookingId);
      releaseNativeBookingLock(bookingId);
      window.dispatchEvent(new CustomEvent("bookingReassigned", { detail: { bookingId, source: `${source}:verified` } }));
    } else if (verdict.kind === "unknown" && !row && workerId) {
      // Not visible to this worker any more: no longer assigned to us. Silent clear.
      pending.delete(bookingId);
      window.dispatchEvent(new CustomEvent("bookingReassigned", { detail: { bookingId, source: `${source}:verified` } }));
    } else if (verdict.kind === "completed") {
      pending.delete(bookingId);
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
  if (announcedNow.has(bookingId) || wasAnnounced(bookingId)) return;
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
  const retry = () => { for (const [id, src] of pending) void verifyCancellationSignal(id, `${src}:retry`); };
  const visible = () => { if (document.visibilityState === "visible") retry(); };
  window.addEventListener(CANCELLATION_SIGNAL_EVENT, onSignal);
  window.addEventListener("online", retry);
  document.addEventListener("visibilitychange", visible);
  const resume = CapApp.addListener("resume", retry);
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
