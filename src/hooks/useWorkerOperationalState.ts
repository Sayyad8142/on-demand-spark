import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { readWorkerOperationalState } from '@/lib/workerOperationalState';
import { useStartupRecovery } from './useStartupRecovery';
import { clearStartupCache } from '@/lib/startupCache';
import { forgetOwnWorker } from '@/lib/ownWorker';
import { resetActiveSnapshot } from '@/lib/activeSnapshot';
import { resetAckCache } from '@/lib/bookingAck';
import { clearFcmOfferTracking } from '@/lib/fcmAckTracker';
import { PAYOUT_READ_KEYS } from '@/lib/payoutRefresh';
import { stopAllPushListeners } from '@/lib/pushListenerLifetime';

/** Advisory current identity. Never signs out shared Auth or infers an archive from errors. */
export function useWorkerOperationalState(accountId: string | undefined) {
  const client = useQueryClient();
  useStartupRecovery(accountId);
  const query = useQuery({
    queryKey: ['worker-operational-state', accountId], enabled: !!accountId,
    queryFn: async () => {
      const answer = await readWorkerOperationalState(accountId!);
      if (answer.kind !== 'confirmed' || answer.state.status === 'unavailable') throw new Error('Operational identity unavailable');
      return answer.state;
    },
    retry: false, networkMode: 'always', staleTime: 2 * 60_000,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const previous = useRef<{ accountId: string; id: string | null } | null>(null);
  const status = query.data?.status;
  const workerId = query.data?.worker_id;
  useEffect(() => {
    if (!accountId || !status || status === 'unavailable') return;
    const prior = previous.current;
    previous.current = { accountId, id: workerId ?? null };
    const changed = prior?.accountId === accountId && prior.id !== (workerId ?? null);
    if (status === 'current' && !changed) return;
    // Worker-only local associations; no Auth signOut, account deletion or token revocation.
    stopAllPushListeners(); resetAckCache(); clearFcmOfferTracking(); forgetOwnWorker(); resetActiveSnapshot(); clearStartupCache();
    for (const prefix of ['worker-profile', 'active-worker-id', 'active-booking', ...PAYOUT_READ_KEYS]) {
      void client.cancelQueries({ queryKey: [prefix, accountId] });
      client.removeQueries({ queryKey: [prefix, accountId] });
    }
  }, [accountId, status, workerId, client]);
  return query;
}
