import { startReadLoop } from './readLoop';
import type { QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const streams = new WeakMap<QueryClient, Map<string, { count: number; stop: () => void }>>();
/** One display-only worker channel per query client + worker, shared by score and ratings. */
export function retainWorkerDisplayRefresh(client: QueryClient, workerId: string) {
  let entries = streams.get(client);
  if (!entries) { entries = new Map(); streams.set(client, entries); }
  let entry = entries.get(workerId);
  if (!entry) {
    let disposed = false, foreground = document.visibilityState !== "hidden";
    let previousDisplay: Record<string, unknown> | undefined;
    const refresh = (keys = ['worker-priority', 'late-start-priority', 'worker-rating-summary', 'worker-completed-reviews']) => {
      if (disposed) return;
      return Promise.all(keys.map(key => client.invalidateQueries({
        queryKey: key === 'late-start-priority' ? [key] : [key, workerId],
        refetchType: foreground && navigator.onLine !== false ? 'active' : 'none',
      })));
    };
    const completed = () => refresh();
    const channel = supabase.channel(`worker-display:${workerId}`).on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'workers', filter: `id=eq.${workerId}`,
    }, payload => {
      const replicaOld = payload?.old as Record<string, unknown> | undefined;
      const old = previousDisplay ?? replicaOld;
      const next = payload?.new as Record<string, unknown> | undefined;
      // With no replica-old fields conservatively refresh; never infer unchanged data.
      const changed = (fields: string[]) => !old || !next || fields.some(f => !(f in old) || old[f] !== next[f]);
      const keys: string[] = [];
      if (changed(['priority_score', 'score_reason'])) keys.push('worker-priority', 'late-start-priority');
      if (changed(['rating', 'total_ratings'])) keys.push('worker-rating-summary', 'worker-completed-reviews');
      if (next) {
        previousDisplay = {};
        for (const field of ["priority_score", "score_reason", "rating", "total_ratings"]) if (field in next) previousDisplay[field] = next[field];
      }
      refresh(keys);
    }).subscribe();
    window.addEventListener('bookingCompleted', completed);
    const stopLoop = startReadLoop({
      intervalMs: 5 * 60_000, immediate: false, maxFailures: 3,
      foregroundChanged: value => { foreground = value; },
      read: async () => {
        await refresh();
        return !['worker-priority', 'worker-rating-summary', 'worker-completed-reviews'].some(key => client.getQueryState([key, workerId])?.status === 'error');
      },
    });
    entry = { count: 0, stop: () => {
      disposed = true; stopLoop(); void supabase.removeChannel(channel);
      window.removeEventListener('bookingCompleted', completed);
    } };
    entries.set(workerId, entry);
  }
  const held = entry; held.count++;
  return () => { if (--held.count === 0) { held.stop(); if (entries!.get(workerId) === held) entries!.delete(workerId); } };
}
