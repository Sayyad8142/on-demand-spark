import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { boundedRead } from "@/lib/requestTimeout";
import { parseOtpAttemptState, otpCountdown, type OtpStage } from "@/lib/otpAttemptPolicy";
import { STARTUP_RECOVERY, captureStartupScope } from "@/lib/startupSession";

/** Only opaque request IDs are retained. No OTP, hash, attempt counter or unlock time is stored. */
export function useOtpAttemptPolicy(bookingId: string, stage: OtpStage) {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const scope = captureStartupScope(userId);
  const client = useQueryClient();
  const key = ["otp-attempt-status", userId, bookingId, stage];
  const storageKey = `otp-request:${userId}:${bookingId}:${stage}`;
  const [tick, setTick] = useState(0);
  const received = useRef({ wall: Date.now(), mono: performance.now() });
  const expiryRead = useRef(false);
  const query = useQuery({ queryKey: key, enabled: !!userId && !!bookingId, retry: false, networkMode: "always",
    refetchOnWindowFocus: true, refetchOnReconnect: true, staleTime: 0,
    queryFn: async ({ signal }) => {
      const res = await boundedRead<{ data: Record<string, unknown> | null; error: { code?: string } | null }>(s => (supabase.rpc as Function)("get_my_otp_attempt_status", {
        p_booking_id: bookingId, p_stage: stage,
        p_request_id: (() => { try { return sessionStorage.getItem(storageKey); } catch { return null; } })(),
      }).abortSignal(s), signal);
      if (res.error) {
        if (["PGRST202", "42883"].includes(res.error.code)) return null; // installed-server compatibility, not an auth fallback
        throw new Error("Could not refresh OTP status");
      }
      if (!scope.current() || ["UNAUTHORIZED", "NOT_ASSIGNED"].includes(String(res.data?.code))) throw new Error("Could not refresh OTP status");
      received.current = { wall: Date.now(), mono: performance.now() };
      if (res.data?.request_response) {
        pendingId.current = null;
        try { sessionStorage.removeItem(storageKey); } catch { /* unavailable */ }
      }
      const parsed = parseOtpAttemptState(res.data);
      if (!parsed || parsed.policyVersion !== 2) throw new Error("Could not refresh OTP status");
      return parsed;
    },
  });
  const state = query.data ?? null;
  const seconds = otpCountdown(state, Math.max(Date.now() - received.current.wall, performance.now() - received.current.mono));
  useEffect(() => {
    expiryRead.current = false;
    if (!state?.locked || state.permanent) return;
    const timer = window.setInterval(() => setTick(t => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, [query.dataUpdatedAt, state?.locked, state?.permanent]);
  useEffect(() => {
    if (state?.locked && !state.permanent && seconds === 0 && !expiryRead.current) {
      expiryRead.current = true;
      void query.refetch(); // must read READY from server; reaching zero alone never unlocks
    }
  }, [seconds, tick, state?.locked, state?.permanent]);
  useEffect(() => {
    const wake = () => { if (document.visibilityState !== "hidden") void query.refetch(); };
    window.addEventListener(STARTUP_RECOVERY, wake);
    document.addEventListener("visibilitychange", wake);
    return () => { window.removeEventListener(STARTUP_RECOVERY, wake); document.removeEventListener("visibilitychange", wake); };
  }, [userId, bookingId, stage]);
  const observe = (raw: unknown) => {
    if (!scope.current()) return;
    const parsed = parseOtpAttemptState(raw);
    if (!parsed) return;
    received.current = { wall: Date.now(), mono: performance.now() };
    client.setQueryData(key, parsed);
  };
  const requestId = () => {
    let id: string | null = null;
    try { id = sessionStorage.getItem(storageKey); } catch { /* unavailable */ }
    if (!id) { id = crypto.randomUUID(); try { sessionStorage.setItem(storageKey, id); } catch { /* memory ref below */ } }
    return id;
  };
  const pendingId = useRef<string | null>(null);
  const getRequestId = () => (pendingId.current ??= requestId());
  const settled = () => { pendingId.current = null; try { sessionStorage.removeItem(storageKey); } catch { /* unavailable */ } };
  useEffect(() => { pendingId.current = null; }, [storageKey]);
  return { state, seconds, blocked: !!state?.locked || query.isPending && !!userId || query.isError,
    supported: state?.policyVersion === 2, checking: query.isFetching, unavailable: query.isError,
    observe, getRequestId, settled, isCurrent: () => scope.current(), refresh: () => query.refetch() };
}
