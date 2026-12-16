import { ownWorkerId, peekOwnWorkerId, readOwnWorkerStatus } from "@/lib/ownWorker";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { confirmedMissingWorker } from "@/lib/accountDataCleanup";

/** Missing own worker on two successful reads, never a network/RLS error. */
export function useDeletedWorkerSession() {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const check = async (initial = false) => {
      const read = () => supabase.from("workers").select("id").or(`user_id.eq.${user.id},id.eq.${user.id}`).maybeSingle();
      try {
        // At start-up the profile/booking reads already prove the worker exists; only a missing answer is re-checked.
        if (initial && await ownWorkerId(user.id)) return;
        // On resume the own-row status read that is already in the air proves the worker still exists.
        const knownId = initial ? null : peekOwnWorkerId(user.id);
        if (knownId && (await readOwnWorkerStatus(knownId)).data) return;
        if (cancelled) return;
        const first = await read();
        if (cancelled || first.error || first.data) return;
        const second = await read();
        if (cancelled || !confirmedMissingWorker(first, second)) return;
        const { data } = await supabase.auth.getSession();
        if (cancelled || data.session?.user.id !== user.id) return;
        await signOut();
        queryClient.clear();
      } catch { /* No logout on connectivity failure. */ }
    };
    void check(true);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    const onOnline = () => { void check(); };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => { cancelled = true; window.removeEventListener("online", onOnline); document.removeEventListener("visibilitychange", onVisible); };
  }, [user?.id, signOut, queryClient]);
}