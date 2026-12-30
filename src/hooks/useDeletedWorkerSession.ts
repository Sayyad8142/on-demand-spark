import { useAuth } from '@/hooks/useAuth';
import { useWorkerOperationalState } from './useWorkerOperationalState';

/** Installed advisory reader replaces ambiguous missing-row/legacy-id logout checks. */
export function useDeletedWorkerSession() {
  const { user } = useAuth();
  return useWorkerOperationalState(user?.id);
}
