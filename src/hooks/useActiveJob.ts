import { readCurrentOperationalWorkerId, isConfirmedOperationalWorkerId } from "@/lib/workerOperationalState";
import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { WORKER_BOOKING_COLUMNS } from "@/lib/workerBookingColumns";
import type { Database } from "@/integrations/supabase/types";
import { ACTIVE_WORK_STATUSES, isActiveWorkStatus } from "@/lib/workSafety";
import { endedBookingIdFromRefetch, endedBookingIdFromUpdate, releaseNativeBookingLock } from "@/lib/bookingEndRelease";
import { BOOKING_DISPLAY_REFRESH, ongoingBookingIds, selectActiveBooking } from "@/lib/activeBookingSelection";
import { handleCancellationSignal, CANCELLATION_CONFIRMED_EVENT } from "@/lib/customerCancellation";
import { mergeActiveBooking, workerVisibleBooking } from "@/lib/activeBookingCache";
import { readStartupCache, writeStartupCache } from "@/lib/startupCache";
import { LIVE_READ_RETRY, assertOnline, timeoutSignal } from "@/lib/requestTimeout";
import type { QueryClient } from "@tanstack/react-query";
import { fetchActiveSnapshot, sharedActiveSnapshot, type ActiveSnapshot } from "@/lib/activeSnapshot";
import { primeOwnWorkerId } from "@/lib/ownWorker";
import { captureStartupScope, assertStartupScope } from "@/lib/startupSession";
import { useStartupRecovery } from "@/hooks/useStartupRecovery";

/** Snapshot the identity read already received, handed once to the first booking read (first open: one request, not two). */
const handoff = new Map<string, { snap: ActiveSnapshot; at: number; scope: ReturnType<typeof captureStartupScope> }>();
function takeHandoff(userId: string): ActiveSnapshot | undefined {
  const h = handoff.get(userId);
  handoff.delete(userId);
  return h && h.scope.current() && Date.now() - h.at < 2_000 ? h.snap : undefined;
}

const WORKER_ID_CACHE = "worker-id";
const WORKER_ID_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

type Booking = Omit<Database["public"]["Tables"]["bookings"]["Row"], "completion_otp">;
const sharedListeners = new Map<string, { count: number; stop: () => void }>();

function startActiveJobListeners(client: QueryClient, userId: string, workerId: string): () => void {
    const scope = captureStartupScope(userId);
    let stopped = false;
    const current = () => !stopped && scope.current();
    const queryKey = ["active-booking", userId, workerId];
    const refetch = () => {
      if (!current()) return Promise.resolve();
      window.dispatchEvent(new CustomEvent(BOOKING_DISPLAY_REFRESH, { detail: { userId } }));
      return client.invalidateQueries({ queryKey });
    };
    const channel = supabase.channel(`active-job:${userId}:${Math.random()}`).on("postgres_changes", {
      event: "*", schema: "public", table: "bookings", filter: `worker_id=eq.${workerId}`,
    }, (payload) => {
      if (!current()) return;
      if (payload.eventType === "DELETE") { void refetch(); return; }
      const incoming = workerVisibleBooking(payload.new) as Booking | null;
      if (!incoming) { void refetch(); return; }
      const endedId = endedBookingIdFromUpdate(incoming, workerId);
      releaseNativeBookingLock(endedId);
      if (incoming.status === "cancelled") handleCancellationSignal(incoming.id, "realtime");
      // Cancel an older HTTP read before writing the newer server event.
      void client.cancelQueries({ queryKey }).then(() => {
        if (!current()) return;
        client.setQueryData<Booking | null>(queryKey, (old) => mergeActiveBooking(old ?? null, incoming, workerId) as Booking | null);
        // A single event cannot reveal the next candidate or the complete anomaly count.
        void refetch();
      });
    }).subscribe();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const refreshSoon = () => { void refetch(); };
    const accepted = () => {
      refreshSoon();
      for (const delay of [1000, 2000, 3000, 4000]) {
        const timer = setTimeout(() => { timers.delete(timer); refreshSoon(); }, delay);
        timers.add(timer);
      }
    };
    const ended = (event: Event) => {
      const id = (event as CustomEvent<{ bookingId?: string }>).detail?.bookingId;
      void client.cancelQueries({ queryKey }).then(() => {
        if (!current()) return;
        client.setQueryData<Booking | null>(queryKey, old => old?.id === id ? null : old ?? null);
        refreshSoon();
      });
    };
    window.addEventListener("bookingAccepted", accepted);
    for (const name of ["bookingStarted", "bookingAcceptanceClosed", "nativeNavigation", "native:navigate"]) window.addEventListener(name, refreshSoon);
    for (const name of ["bookingCompleted", "bookingReassigned", CANCELLATION_CONFIRMED_EVENT]) window.addEventListener(name, ended);
    return () => {
      stopped = true;
      void supabase.removeChannel(channel);
      timers.forEach(clearTimeout);
      window.removeEventListener("bookingAccepted", accepted);
      for (const name of ["bookingStarted", "bookingAcceptanceClosed", "nativeNavigation", "native:navigate"]) window.removeEventListener(name, refreshSoon);
      for (const name of ["bookingCompleted", "bookingReassigned", CANCELLATION_CONFIRMED_EVENT]) window.removeEventListener(name, ended);
    };
}

/** Account-keyed memory cache shared by Home and App. Cache is display-only. */
export function useActiveJob(userId: string | undefined) {
  const client = useQueryClient();
  useStartupRecovery(userId);
  const worker = useQuery({
    queryKey: ["active-worker-id", userId], enabled: !!userId, staleTime: 60_000, ...LIVE_READ_RETRY,
    // Every booking refresh re-proves the id through the same server read, so resume does not ask twice.
    refetchOnWindowFocus: false, refetchOnReconnect: false,
    // A persisted legacy id alone is never proof of current operational identity.
    initialData: () => {
      const id = readStartupCache<string>(WORKER_ID_CACHE, userId, WORKER_ID_CACHE_MAX_AGE_MS);
      return userId && id && isConfirmedOperationalWorkerId(userId, id) ? id : undefined;
    },
    initialDataUpdatedAt: 0,
    queryFn: async ({ signal }) => {
      assertOnline();
      const scope = captureStartupScope(userId);
      // One server read answers identity and booking together; older servers fall back to the direct reads.
      const [snap, operationalId] = await Promise.all([
        sharedActiveSnapshot(userId ?? ""), readCurrentOperationalWorkerId(userId!),
      ]);
      assertStartupScope(scope);
      if (signal.aborted) throw new Error("Cancelled identity refresh");
      if (snap && snap.workerId !== operationalId) throw new Error("Operational booking snapshot unavailable");
      if (snap) {
        writeStartupCache(WORKER_ID_CACHE, userId, snap.workerId);
        primeOwnWorkerId(userId, snap.workerId);
        if (snap.workerId) {
          const state = client.getQueryState(["active-booking", userId, snap.workerId]);
          if (!state || (!state.dataUpdatedAt && state.fetchStatus === "idle")) handoff.set(userId ?? "", { snap, at: Date.now(), scope });
        }
        return snap.workerId;
      }
      const t = timeoutSignal(signal);
      try {
        const id = await Promise.race([
          Promise.resolve(operationalId),
          new Promise<never>((_, reject) => t.signal.addEventListener("abort", () => reject(new Error("Identity read timed out")), { once: true })),
        ]);
        assertStartupScope(scope);
        if (signal.aborted) throw new Error("Cancelled identity refresh");
        writeStartupCache(WORKER_ID_CACHE, userId, id);
        return id;
      } finally { t.done(); }
    },
  });
  const workerId = worker.data;
  const key = ["active-booking", userId, workerId] as const;
  const job = useQuery({
    queryKey: key, enabled: !!userId && !!workerId, staleTime: 0, ...LIVE_READ_RETRY,
    queryFn: async ({ signal }) => {
      assertOnline();
      const scope = captureStartupScope(userId);
      // First load shares the start-up snapshot; every later refresh asks the server again.
      const initial = !client.getQueryState(key)?.dataUpdatedAt;
      let snap = initial ? takeHandoff(userId ?? "") : undefined;
      if (snap === undefined) snap = (initial ? await sharedActiveSnapshot(userId ?? "") : await fetchActiveSnapshot(signal, userId)) ?? undefined;
      assertStartupScope(scope);
      let result: { data: unknown; error: unknown };
      let candidates: Booking[];
      if (snap && snap.workerId === workerId && snap.candidates) {
        candidates = snap.candidates as unknown as Booking[];
        result = { data: selectActiveBooking(candidates, workerId), error: null };
      }
      else {
        // The server named a different own worker than the remembered one: re-check identity, read directly meanwhile.
        if (snap && snap.workerId !== workerId) void client.invalidateQueries({ queryKey: ["active-worker-id", userId] });
        const t = timeoutSignal(signal);
        const answer = await supabase.from("bookings").select(WORKER_BOOKING_COLUMNS)
          .eq("worker_id", workerId ?? "").in("status", [...ACTIVE_WORK_STATUSES])
          .order("created_at", { ascending: false }).order("id", { ascending: true }).abortSignal(t.signal)
          .then((r) => { t.done(); return r; }, (e) => { t.done(); throw e; });
        candidates = (answer.data ?? []) as Booking[];
        result = { data: selectActiveBooking(candidates, workerId ?? ""), error: answer.error };
      }
      if (result.error) throw result.error;
      assertStartupScope(scope);
      if (signal.aborted) throw new Error("Cancelled booking refresh");
      client.setQueryData(["ongoing-booking-ids", userId, workerId], ongoingBookingIds(candidates, workerId ?? ""));
      const previous = client.getQueryData<Booking | null>(key);
      // Active-only snapshots omit cancelled rows; verify the lost own booking before forgetting it.
      if (previous?.id && !candidates.some(b => b.id === previous.id)) handleCancellationSignal(previous.id, "active-refetch");
      // A display-hidden future assignment is still active server work, not proof of an end.
      releaseNativeBookingLock(endedBookingIdFromRefetch(previous?.id ?? null, candidates[0] ?? null, true));
      const data = result.data as Booking | null;
      return data;
    },
  });
  const anomalyKey = ["ongoing-booking-ids", userId, workerId];
  const anomalies = useQuery<string[]>({ queryKey: anomalyKey, queryFn: () => client.getQueryData<string[]>(anomalyKey) ?? [], enabled: false, initialData: [] });
  const refetch = useCallback(async () => {
    if (!userId) return;
    // A failed identity read is retried too, otherwise Retry could never recover.
    if (!workerId) { await client.invalidateQueries({ queryKey: ["active-worker-id", userId] }); return; }
    await client.invalidateQueries({ queryKey: ["active-booking", userId, workerId] });
  }, [client, userId, workerId]);

  // Home and the app shell both use this hook: they share ONE realtime channel and one set of listeners.
  useEffect(() => {
    if (!userId || !workerId) return;
    const id = `${userId}:${workerId}`;
    let entry = sharedListeners.get(id);
    if (!entry) { entry = { count: 0, stop: startActiveJobListeners(client, userId, workerId) }; sharedListeners.set(id, entry); }
    entry.count += 1;
    const held = entry;
    return () => {
      held.count -= 1;
      if (held.count <= 0) { held.stop(); if (sharedListeners.get(id) === held) sharedListeners.delete(id); }
    };
  }, [client, userId, workerId]);


  // Identity failures recover through the same account-scoped lifecycle listener as booking/profile reads.

  const updateJobStatus = async (bookingId: string, newStatus: string) => {
    const { error } = await supabase.rpc("worker_set_booking_status", { p_booking_id: bookingId, p_new_status: newStatus });
    if (error) throw error;
    if (!isActiveWorkStatus(newStatus)) {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Booking | null>(key, old => old?.id === bookingId ? null : old ?? null);
    }
    await refetch();
    return true;
  };
  return {
    activeJob: userId ? job.data ?? null : null,
    ongoingBookingIds: userId ? anomalies.data ?? [] : [],
    loading: !!userId && (worker.isPending || (!!workerId && job.isPending)),
    // The live read failed and nothing is known: say so instead of looking like "no booking".
    error: !!userId && !job.data && ((worker.isError && !workerId) || job.isError),
    refreshError: !!userId && !!job.data && (worker.isError || job.isError),
    retrying: worker.isFetching || job.isFetching,
    checked: !userId || (worker.isSuccess && (!workerId || job.isSuccess)),
    updateJobStatus, refetch,
  };
}
