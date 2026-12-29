import { ownWorkerId, peekOwnWorkerId, readOwnWorkerStatus } from "@/lib/ownWorker";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { confirmedMissingWorker } from "@/lib/accountDataCleanup";
import {useLocation} from 'react-router-dom';
import {revalidateSignInEligibility} from '@/lib/loginEligibility';
import { assertOnline, boundedRead } from '@/lib/requestTimeout';

/** Missing own worker on two successful reads, never a network/RLS error. */
export function useDeletedWorkerSession() {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const {pathname}=useLocation();
  const accountId=user?.id;
  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    let running = false;
    const check = async (initial = false) => {
      if (running || cancelled || navigator.onLine === false || document.visibilityState === 'hidden') return;
      running = true;
      const read = () => boundedRead(() => supabase.from("workers").select("id").or(`user_id.eq.${accountId},id.eq.${accountId}`).maybeSingle());
      try {
        assertOnline();
        // At start-up the profile/booking reads already prove the worker exists; only a missing answer is re-checked.
        if (initial && await ownWorkerId(accountId)) return;
        // On resume the own-row status read that is already in the air proves the worker still exists.
        const knownId = initial ? null : peekOwnWorkerId(accountId);
        if (knownId && (await readOwnWorkerStatus(knownId)).data) return;
        if (cancelled) return;
        const first = await read();
        if (cancelled || first.error || first.data) return;
        const second = await read();
        if (cancelled || !confirmedMissingWorker(first, second)) return;
        const { data } = await supabase.auth.getSession();
        if (cancelled || data.session?.user.id !== accountId) return;
        // A verified new applicant legitimately has no worker row yet.
        // Local resume metadata alone cannot suppress deleted-account cleanup.
        if(pathname==='/bank-onboarding' && await revalidateSignInEligibility()==='not_registered') return;
        if(cancelled || (await supabase.auth.getSession()).data.session?.user.id!==accountId)return;
        await signOut();
        queryClient.clear();
      } catch { /* No logout on connectivity failure. */ }
      finally { running = false; }
    };
    void check(true);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    const onOnline = () => { void check(); };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => { cancelled = true; window.removeEventListener("online", onOnline); document.removeEventListener("visibilitychange", onVisible); };
  }, [accountId, signOut, queryClient,pathname]);
}