import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { PayoutRecord } from "@/lib/payoutDisplay";
import { fetchAllWorkerPayouts } from "@/lib/workerPayoutsApi";
import { assertOnline, boundedRead } from "@/lib/requestTimeout";

export interface UseWorkerPayouts {
  payouts: PayoutRecord[];
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
}

/**
 * Read-only payout records for a worker with realtime updates and refresh on
 * foreground / reconnect. Keeps the last good data visible when a refresh fails.
 */
export function useWorkerPayouts(workerId: string | null | undefined, onChange?: (row: Partial<PayoutRecord>) => void): UseWorkerPayouts {
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [owner, setOwner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const reqId = useRef(0);
  const flights = useRef(new Map<string, Promise<void>>());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const refresh = useCallback((): Promise<void> => {
    if (!workerId) { setLoading(false); return Promise.resolve(); }
    const existing = flights.current.get(workerId);
    if (existing) return existing;
    const id = ++reqId.current;
    const pending = Promise.resolve().then(async () => {
    try {
      assertOnline();
      const rows = await boundedRead(() => fetchAllWorkerPayouts(workerId), undefined, 12_000);
      if (id !== reqId.current) return;
      setPayouts(rows);
      setOwner(workerId);
      setError(null);
      setLastUpdated(new Date());
    } catch (e) {
      if (id !== reqId.current) return;
      console.warn("[payouts] load failed", (e as { message?: string })?.message);
      setError("load_failed");
    } finally {
      if (id === reqId.current) setLoading(false);
      if (flights.current.get(workerId) === pending) flights.current.delete(workerId);
    }
    });
    flights.current.set(workerId, pending);
    return pending;
  }, [workerId]);

  useEffect(() => {
    ++reqId.current;
    setOwner(workerId ?? null);
    setPayouts([]); setError(null); setLastUpdated(null); setLoading(true);
    void refresh();
    return () => { ++reqId.current; flights.current.clear(); };
  }, [refresh]);

  // Foreground + reconnect refresh
  useEffect(() => {
    if (!workerId) return;
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    const onOnline = () => { if (document.visibilityState !== 'hidden' && navigator.onLine !== false) void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("payoutSuccess", onOnline);
    window.addEventListener("bankRegistered", onOnline);
    let disposed = false;
    let sub: { remove: () => void } | null = null;
    import("@capacitor/app")
      .then(({ App }) => App.addListener("appStateChange", (s) => { if (s.isActive) refresh(); }))
      .then((h) => { if (disposed) h.remove(); else sub = h; })
      .catch(() => undefined);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("payoutSuccess", onOnline);
      window.removeEventListener("bankRegistered", onOnline);
      sub?.remove();
    };
  }, [workerId, refresh]);

  // Realtime
  useEffect(() => {
    if (!workerId) return;
    const changed = (payload: { new: unknown }) => {
      onChangeRef.current?.(payload.new as Partial<PayoutRecord>);
      if (document.visibilityState !== 'hidden' && navigator.onLine !== false) void refresh();
    };
    const channel = supabase
      .channel(`worker-payouts-${workerId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "worker_payouts", filter: `worker_id=eq.${workerId}` }, changed)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "worker_payouts", filter: `worker_id=eq.${workerId}` }, changed)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [workerId, refresh]);

  return { payouts: owner === workerId ? payouts : [], loading, error: owner === workerId ? error : null, lastUpdated: owner === workerId ? lastUpdated : null, refresh };
}
