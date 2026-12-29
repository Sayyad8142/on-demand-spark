import { retainWorkerDisplayRefresh } from "@/lib/workerDisplayRefresh";
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchCompletedReviews, fetchRatingSummary } from '@/lib/workerRatings';

/** Read-only and account-keyed; events invalidate values, never trust event payloads. */
export function useWorkerRatings(workerId: string | null | undefined, includeReviews = false) {
  const client = useQueryClient();
  const summary = useQuery({
    queryKey: ['worker-rating-summary', workerId],
    queryFn: () => workerId ? fetchRatingSummary(workerId) : Promise.reject(new Error('No worker')),
    enabled: !!workerId, staleTime: 30_000, refetchOnMount: true,
    // The summary also refreshes on app resume and rating events; a 5-minute safety refresh saves data and battery.
    refetchInterval: false, refetchIntervalInBackground: false, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const reviews = useQuery({
    queryKey: ['worker-completed-reviews', workerId],
    queryFn: () => workerId ? fetchCompletedReviews(workerId) : Promise.reject(new Error('No worker')),
    enabled: !!workerId && includeReviews, staleTime: 30_000, refetchOnMount: true,
    refetchInterval: false, refetchIntervalInBackground: false, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  useEffect(() => {
    if (!workerId) return;
    return retainWorkerDisplayRefresh(client, workerId);
  }, [workerId, client]);
  return { summary, reviews };
}