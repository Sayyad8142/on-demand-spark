import { useQuery, useQueryClient } from "@tanstack/react-query";
import { readWorkerEarnedTotals, WORKER_EARNED_TOTALS_KEY } from "@/lib/workerEarnedTotals";

export function useWorkerEarnedTotals(accountId: string | null | undefined) {
  const cache = useQueryClient();
  const key = [WORKER_EARNED_TOTALS_KEY, accountId ?? "none"];
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const result = await readWorkerEarnedTotals(undefined, accountId ?? undefined);
      const previous = cache.getQueryData<Awaited<ReturnType<typeof readWorkerEarnedTotals>>>(key);
      if (previous?.ledgerRevision != null && (result.ledgerRevision == null || result.ledgerRevision < previous.ledgerRevision ||
        (result.ledgerRevision === previous.ledgerRevision && Date.parse(result.asOf!) < Date.parse(previous.asOf!)))) throw new Error("earning_revision_stale");
      return result;
    }, enabled: !!accountId,
    staleTime: 30_000, gcTime: 0, retry: 1,
    refetchOnWindowFocus: true, refetchOnReconnect: true,
  });
}