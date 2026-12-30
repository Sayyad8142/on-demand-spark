import { beforeEach, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
const h = vi.hoisted(() => ({ signOut: vi.fn(), read: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'verified-account' }, signOut: h.signOut }) }));
vi.mock('../useWorkerOperationalState', () => ({ useWorkerOperationalState: h.read }));
import { useDeletedWorkerSession } from '../useDeletedWorkerSession';
beforeEach(() => { vi.clearAllMocks(); });
it.each(['current', 'fresh_registration_required', 'reauthentication_required', 'unavailable'])('delegates %s to the installed advisory contract without signing out shared authentication', status => {
  const answer = { data: { contract_version: 1, status, worker_id: status === 'current' ? 'new-worker' : null, bank_requirement: 'required' } };
  h.read.mockReturnValue(answer);
  const hook = renderHook(() => useDeletedWorkerSession());
  expect(h.read).toHaveBeenCalledWith('verified-account');
  expect(hook.result.current).toBe(answer);
  expect(h.signOut).not.toHaveBeenCalled(); hook.unmount();
});
