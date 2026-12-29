import { retainWorkerDisplayRefresh } from "@/lib/workerDisplayRefresh";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { leaderboardScore } from "@/lib/leaderboardRanking";

/** Shared exact server score; event payloads never supply score values. */
export function useWorkerPriority(workerId: string | null | undefined) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["worker-priority", workerId],
    enabled: !!workerId,
    queryFn: async () => {
      if (!workerId) throw new Error("No worker");
      const { data, error } = await supabase.from("workers").select("priority_score,score_reason").eq("id", workerId).maybeSingle();
      if (error) throw error;
      return { score: leaderboardScore(data?.priority_score), reason: data?.score_reason ?? null };
    },
    staleTime: 30_000, refetchOnMount: true, // Live changes arrive through the channel, resume and booking events; this is only a safety refresh.
    refetchInterval: false, refetchIntervalInBackground: false, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  useEffect(() => {
    if (!workerId) return;
    return retainWorkerDisplayRefresh(client, workerId);
  }, [workerId, client]);
  return query;
}