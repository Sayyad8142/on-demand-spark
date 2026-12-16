/**
 * Shared "which worker am I" and own-row reads for start-up and resume, so the many parts
 * of the app that need the same answer at the same moment share ONE request.
 * Display/subscription use only: Accept, Reject, cancellation, OTP and availability taps
 * keep their own server checks at tap time and never read from here.
 */
import { supabase } from "@/integrations/supabase/client";

const ID_MAX_AGE_MS = 5 * 60_000;
/** Callers arriving within this window of a request that is still running share it. */
const JOIN_WINDOW_MS = 1_000;

const knownIds = new Map<string, { id: string; at: number }>();
const idReads = new Map<string, Promise<string | null>>();
const idSources = new Map<string, Set<Promise<string | null | undefined>>>();

/** A read that already proved the caller's own worker id (profile, start-up snapshot). */
export function primeOwnWorkerId(userId: string | null | undefined, workerId: string | null | undefined): void {
  if (userId && workerId) knownIds.set(userId, { id: workerId, at: Date.now() });
}

/** A request already in the air that will reveal the worker id; identity callers wait for it instead of asking again. */
export function registerOwnWorkerSource(userId: string | null | undefined, source: Promise<string | null | undefined>): void {
  if (!userId) return;
  const set = idSources.get(userId) ?? new Set();
  idSources.set(userId, set);
  const tracked = source.catch(() => undefined);
  set.add(tracked);
  void tracked.then((id) => { set.delete(tracked); if (!set.size && idSources.get(userId) === set) idSources.delete(userId); primeOwnWorkerId(userId, id); });
}

/** Already-proven own worker id, if any (no request). */
export function peekOwnWorkerId(userId: string | null | undefined): string | null {
  return (userId && knownIds.get(userId)?.id) || null;
}

function firstId(sources: Promise<string | null | undefined>[]): Promise<string | null> {
  return new Promise((resolve) => {
    let left = sources.length;
    if (!left) resolve(null);
    for (const s of sources) void s.then((id) => { if (id) resolve(id); else if (--left === 0) resolve(null); });
  });
}

async function readId(userId: string): Promise<string | null> {
  const own = await supabase.from("workers").select("id").eq("user_id", userId).maybeSingle();
  if (own.error) throw own.error;
  if (own.data?.id) return own.data.id;
  const legacy = await supabase.from("workers").select("id").eq("id", userId).maybeSingle();
  if (legacy.error) throw legacy.error;
  return legacy.data?.id ?? null;
}

/**
 * The signed-in worker's own id. Throws on a failed read (never reports "no worker" for a network error).
 * `fresh` always asks the server (used where a missing row must be proven, e.g. deleted-account checks).
 */
export async function ownWorkerId(userId: string | null | undefined, opts: { fresh?: boolean } = {}): Promise<string | null> {
  if (!userId) return null;
  if (!opts.fresh) {
    // Let requests started in the same screen update register first.
    await Promise.resolve(); await Promise.resolve();
    const known = knownIds.get(userId);
    if (known && Date.now() - known.at < ID_MAX_AGE_MS) return known.id;
    const sources = idSources.get(userId);
    if (sources?.size) {
      const id = await firstId([...sources]);
      if (id) return id;
    }
    const running = idReads.get(userId);
    if (running) return running;
  }
  const read = readId(userId).then(
    (id) => { if (idReads.get(userId) === read) idReads.delete(userId); primeOwnWorkerId(userId, id); return id; },
    (error) => { if (idReads.get(userId) === read) idReads.delete(userId); throw error; },
  );
  if (!opts.fresh) idReads.set(userId, read);
  return read;
}

type Answer<T> = { data: T | null; error: unknown };
function joinable<T>(running: Map<string, { at: number; request: Promise<Answer<T>> }>, key: string, start: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<Answer<T>> {
  const current = running.get(key);
  if (current && Date.now() - current.at < JOIN_WINDOW_MS) return current.request;
  const entry = { at: Date.now(), request: Promise.resolve(start()).then(
    (answer) => ({ data: (answer.data ?? null) as T | null, error: answer.error }),
    (error) => ({ data: null, error }),
  ).finally(() => { if (running.get(key) === entry) running.delete(key); }) };
  running.set(key, entry);
  return entry.request;
}

export const OWN_WORKER_STATUS_COLUMNS = "is_available, approval_status, availability_requires_approval, notification_health, fcm_token_status, is_busy, is_blocked, last_heartbeat_at";
export type OwnWorkerStatus = {
  is_available: boolean | null; approval_status: string | null; availability_requires_approval: boolean | null;
  notification_health: string | null; fcm_token_status: string | null; is_busy: boolean | null; is_blocked: boolean | null; last_heartbeat_at: string | null;
};
const statusReads = new Map<string, { at: number; request: Promise<Answer<OwnWorkerStatus>> }>();
/** Live own-row status. Only a request still in the air (and under a second old) is shared; nothing is kept afterwards. */
export function readOwnWorkerStatus(workerId: string): Promise<Answer<OwnWorkerStatus>> {
  return joinable(statusReads, workerId, () => supabase.from("workers").select(OWN_WORKER_STATUS_COLUMNS).eq("id", workerId).maybeSingle());
}

export type SavedSlotRow = { day_of_week: number; slots: string[] | null };
const slotReads = new Map<string, { at: number; request: Promise<Answer<SavedSlotRow[]>> }>();
/** Live saved working hours, shared the same way. Tap-time checks before going ON do not use this. */
export function readSavedSlotRows(workerId: string): Promise<Answer<SavedSlotRow[]>> {
  return joinable(slotReads, workerId, () => supabase.from("worker_availability").select("day_of_week, slots").eq("worker_id", workerId));
}

/** Logout / account change. */
export function forgetOwnWorker(): void {
  knownIds.clear(); idReads.clear(); idSources.clear(); statusReads.clear(); slotReads.clear();
}
