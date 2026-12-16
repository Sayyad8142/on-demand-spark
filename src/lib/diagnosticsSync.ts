/**
 * Local diagnostic queue for Worker Focus.
 *
 * Events are saved on the phone (survive no-internet) and flushed when the
 * connection returns. The server sender is OFF until the backend receiver in
 * docs/worker-focus-diagnostics-handoff-2026-10-22.md is approved and
 * deployed — until then events only stay on the phone (bounded, deduped).
 * Never contains tokens or credentials (see makeEvent).
 */
import { enqueue, makeEvent, type DiagnosticEvent, type DiagnosticKind } from "./workerDiagnostics";

const KEY = "worker_diagnostics_queue_v1";

/** Flip only after the backend receiver is approved and deployed. */
export const DIAGNOSTICS_SERVER_SYNC_ENABLED = false;

export type DiagnosticsSender = (events: DiagnosticEvent[]) => Promise<{ acceptedIds: string[] }>;

function read(): DiagnosticEvent[] {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.slice(-50) : [];
  } catch { return []; }
}
function write(q: DiagnosticEvent[]) {
  try { localStorage.setItem(KEY, JSON.stringify(q)); } catch { /* storage full: drop */ }
}

export function recordDiagnostic(kind: DiagnosticKind, data: DiagnosticEvent["data"] = {}, now = Date.now()): DiagnosticEvent {
  const ev = makeEvent(kind, data, now);
  write(enqueue(read(), ev));
  return ev;
}

export function pendingDiagnostics(): DiagnosticEvent[] { return read(); }

let flushing = false;
/** Sends queued events; removes only the ones the server confirmed. Never throws. */
export async function flushDiagnostics(sender: DiagnosticsSender | null): Promise<number> {
  if (!sender || flushing) return 0;
  const q = read();
  if (q.length === 0) return 0;
  flushing = true;
  try {
    const { acceptedIds } = await sender(q);
    const ok = new Set(acceptedIds);
    write(read().filter((e) => !ok.has(e.id)));
    return ok.size;
  } catch {
    return 0;
  } finally {
    flushing = false;
  }
}

/** Logout clears the queue so the next worker on this phone never sends someone else's events. */
export function clearDiagnostics() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }

/** Piggyback on existing heartbeat metadata; never call a missing receiver or discard unconfirmed events. */
export function diagnosticHeartbeatBatch(now = Date.now()): DiagnosticEvent[] {
  return read().filter(e => { const age = now - Date.parse(e.observed_at); return age >= 0 && age < 24 * 60 * 60 * 1000; }).slice(-12);
}

/**
 * Removes a heartbeat batch only when the receiver's reply counts a final answer
 * (stored or refused) for every event sent. A missing or partial count keeps the
 * events for the next existing heartbeat; nothing here schedules a retry.
 */
export function settleHeartbeatBatch(sent: DiagnosticEvent[], reply: unknown): number {
  if (sent.length === 0) return 0;
  const counts = (reply as { diagnostics?: { accepted?: unknown; rejected?: unknown } } | null | undefined)?.diagnostics;
  const accepted = counts?.accepted, rejected = counts?.rejected;
  if (typeof accepted !== "number" || typeof rejected !== "number") return 0;
  if (!Number.isInteger(accepted) || !Number.isInteger(rejected) || accepted < 0 || rejected < 0) return 0;
  if (accepted + rejected < sent.length) return 0;
  const done = new Set(sent.map((e) => e.id));
  write(read().filter((e) => !done.has(e.id)));
  return done.size;
}
