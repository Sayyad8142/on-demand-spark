import { useEffect } from 'react';
import { usePerformanceScoreHistory } from './usePerformanceScoreHistory';

/** Drain exact, own-session pages only while this screen is mounted.
 * The installed v1 contract has no calendar-month aggregate; do not label partial sums as totals.
 */
export function useScoreHistoryScreen(workerId: string | null | undefined) {
  const query = usePerformanceScoreHistory(workerId, 20);
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError)
      void fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);
  return query;
}