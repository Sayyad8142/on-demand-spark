import { useQuery } from "@tanstack/react-query";
import { readWorkerEarnedTotals, WORKER_EARNED_TOTALS_KEY } from "@/lib/workerEarnedTotals";

export function useWorkerEarnedTotals(accountId: string | null | undefined) {
  return useQuery({
    queryKey: [WORKER_EARNED_TOTALS_KEY, accountId ?? "none"],
    queryFn: () => readWorkerEarnedTotals(undefined, accountId ?? undefined), enabled: !!accountId,
    staleTime: 30_000, gcTime: 0, retry: 1,
    refetchOnWindowFocus: true, refetchOnReconnect: true,
  });
}