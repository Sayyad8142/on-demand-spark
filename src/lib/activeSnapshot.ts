/**
 * Start-up snapshot: the caller's own worker id and safe active candidates in ONE server read
 * (`get_my_active_booking`, invoker rights, identity from the login only).
 * Legacy single-booking replies remain parseable for identity, but the hook re-reads all
 * own active candidates before selecting. Versioned candidates are display-only.
 */
import { supabase } from "@/integrations/supabase/client";
import { WORKER_BOOKING_COLUMNS } from "@/lib/workerBookingColumns";
import { ACTIVE_WORK_STATUSES } from "@/lib/workSafety";
import { boundedRead } from "@/lib/requestTimeout";
import { captureStartupScope, assertStartupScope } from "@/lib/startupSession";
import { registerOwnWorkerSource } from "@/lib/ownWorker";
import { selectActiveBooking, type SelectionRow } from "@/lib/activeBookingSelection";

export type ActiveSnapshot = { workerId: string | null; booking: Record<string, unknown> | null; candidates?: Record<string, unknown>[] };

const COLUMNS = WORKER_BOOKING_COLUMNS.split(",");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Strict parser: anything unexpected means "not usable", never a guessed booking. */
export function parseActiveSnapshot(value: unknown): ActiveSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.v !== 1) return null;
  if (v.worker_id === null) return v.booking === null ? { workerId: null, booking: null } : null;
  if (typeof v.worker_id !== "string" || !UUID.test(v.worker_id)) return null;
  if (v.selection_version === 2) {
    if (!Array.isArray(v.candidates)) return null;
    const candidates: Record<string, unknown>[] = [];
    for (const candidate of v.candidates) {
      const parsed = parseActiveSnapshot({ v: 1, worker_id: v.worker_id, booking: candidate });
      if (!parsed?.booking) return null;
      candidates.push(parsed.booking);
    }
    if (new Set(candidates.map(b => b.id)).size !== candidates.length) return null;
    return { workerId: v.worker_id, candidates, booking: selectActiveBooking(candidates as unknown as SelectionRow[], v.worker_id) as unknown as Record<string, unknown> | null };
  }
  if (v.booking === null || v.booking === undefined) return { workerId: v.worker_id, booking: null };
  if (typeof v.booking !== "object" || Array.isArray(v.booking)) return null;
  const b = v.booking as Record<string, unknown>;
  if (typeof b.id !== "string" || b.worker_id !== v.worker_id) return null;
  if (!(ACTIVE_WORK_STATUSES as readonly string[]).includes(String(b.status))) return null;
  // Exactly the columns the app reads directly; never the customer's completion code.
  const out: Record<string, unknown> = {};
  for (const c of COLUMNS) { if (!(c in b)) return null; out[c] = b[c]; }
  return { workerId: v.worker_id, booking: out };
}

let unsupported = false;
let generation = 0;
const running = new Map<string, { at: number; request: Promise<ActiveSnapshot | null> }>();

/** The server does not have the function (older database): stop asking for this session. */
function functionMissing(error: { code?: string } | null | undefined, status?: number): boolean {
  return status === 404 || error?.code === "PGRST202" || error?.code === "42883";
}
/** Any other answer that came from the server (not the network): use the direct reads for this one call only. */
function serverAnswered(error: { code?: string } | null | undefined): boolean {
  return /^(PGRST|[0-9A-Z]{5}$)/.test(error?.code ?? "");
}

/** One fresh snapshot. `null` = not available on this server (use the direct reads). Throws on network failure/time-out. */
export async function fetchActiveSnapshot(signal?: AbortSignal, userId?: string): Promise<ActiveSnapshot | null> {
  if (userId) assertStartupScope(captureStartupScope(userId));
  if (unsupported) return null;
  const held = generation;
  const scope = captureStartupScope(userId);
  const answer = await boundedRead(async inner => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- function is newer than the generated types
    const builder = (supabase.rpc as any)("get_my_active_booking");
    return await (typeof builder?.abortSignal === "function" ? builder.abortSignal(inner) : builder) as { data: unknown; error: { code?: string; message?: string } | null; status?: number } | undefined;
  }, signal);
    if (held !== generation) throw new Error("Obsolete snapshot read");
    if (userId) assertStartupScope(scope);
    if (!answer) { unsupported = true; return null; }
    if (answer.error) {
      if (functionMissing(answer.error, answer.status)) { unsupported = true; return null; }
      // e.g. an expired login: the direct reads report it exactly as before; the next refresh tries this read again.
      if (serverAnswered(answer.error)) return null;
      throw answer.error;
    }
    const parsed = parseActiveSnapshot(answer.data);
    if (!parsed) { unsupported = true; return null; }
    return parsed;
}

/** First-load callers that ask at the same moment share one request; later refreshes always ask again. */
export function sharedActiveSnapshot(userId: string): Promise<ActiveSnapshot | null> {
  const current = running.get(userId);
  if (current && Date.now() - current.at < 1_000) return current.request;
  const entry = { at: Date.now(), request: fetchActiveSnapshot(undefined, userId).finally(() => { if (running.get(userId) === entry) running.delete(userId); }) };
  running.set(userId, entry);
  registerOwnWorkerSource(userId, entry.request.then((s) => s?.workerId));
  return entry.request;
}

export function resetActiveSnapshot(): void { generation += 1; unsupported = false; running.clear(); }
