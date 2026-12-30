import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ read: vi.fn(), stop: vi.fn(), forget: vi.fn(), reset: vi.fn(), clear: vi.fn() }));
vi.mock('@/lib/workerOperationalState', () => ({ readWorkerOperationalState: h.read }));
vi.mock('../useStartupRecovery', () => ({ useStartupRecovery: vi.fn() }));
vi.mock('@/lib/pushListenerLifetime', () => ({ stopAllPushListeners: h.stop }));
vi.mock('@/lib/ownWorker', () => ({ forgetOwnWorker: h.forget }));
vi.mock('@/lib/activeSnapshot', () => ({ resetActiveSnapshot: h.reset }));
vi.mock('@/lib/startupCache', () => ({ clearStartupCache: h.clear }));
vi.mock('@/lib/bookingAck', () => ({ resetAckCache: vi.fn() }));
vi.mock('@/lib/fcmAckTracker', () => ({ clearFcmOfferTracking: vi.fn() }));
import { useWorkerOperationalState } from '../useWorkerOperationalState';
const state = (status: string, id: string | null = status === 'current' ? 'worker-A' : null) => ({ kind: 'confirmed', state: { contract_version: 1, status, worker_id: id, bank_requirement: 'required' } });
const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
};
beforeEach(() => { vi.clearAllMocks(); h.read.mockResolvedValue(state('current')); localStorage.clear(); });
it('existing current workers keep their operational UUID without claiming bank verification', async () => {
  const { client, wrapper } = setup(); const hook = renderHook(() => useWorkerOperationalState('A'), { wrapper });
  await waitFor(() => expect(hook.result.current.data?.worker_id).toBe('worker-A'));
  expect(hook.result.current.data?.bank_requirement).toBe('required'); expect(h.stop).not.toHaveBeenCalled();
  hook.unmount(); client.clear();
});
it.each(['reauthentication_required', 'fresh_registration_required'])('confirmed %s clears only worker associations, not shared Auth or Admin/customer caches', async status => {
  h.read.mockResolvedValue(state(status)); const { client, wrapper } = setup();
  client.setQueryData(['payout-v2-status', 'A'], { historical: true });
  client.setQueryData(['admin-workers', 'A'], { shared: true }); client.setQueryData(['customer-orders', 'A'], { shared: true });
  localStorage.setItem('shared-auth', 'unchanged');
  const hook = renderHook(() => useWorkerOperationalState('A'), { wrapper });
  await waitFor(() => expect(h.stop).toHaveBeenCalledOnce());
  expect(client.getQueryData(['payout-v2-status', 'A'])).toBeUndefined();
  expect(client.getQueryData(['admin-workers', 'A'])).toEqual({ shared: true });
  expect(client.getQueryData(['customer-orders', 'A'])).toEqual({ shared: true });
  expect(localStorage.getItem('shared-auth')).toBe('unchanged'); hook.unmount(); client.clear();
});
it.each([{ kind: 'unavailable', reason: 'read_failed' }, state('unavailable')])('outage never clears identity or financial information: %j', async reply => {
  h.read.mockResolvedValue(reply); const { client, wrapper } = setup(); client.setQueryData(['payout-v2-status', 'A'], { balance: 500 });
  const hook = renderHook(() => useWorkerOperationalState('A'), { wrapper });
  await waitFor(() => expect(hook.result.current.isError).toBe(true));
  expect(h.stop).not.toHaveBeenCalled(); expect(client.getQueryData(['payout-v2-status', 'A'])).toEqual({ balance: 500 });
  h.read.mockResolvedValue(state('current')); await act(async () => { await hook.result.current.refetch(); });
  await waitFor(() => expect(hook.result.current.data?.status).toBe('current')); hook.unmount(); client.clear();
});
it('a new current worker UUID removes old-account financial and active-job caches', async () => {
  const { client, wrapper } = setup(); const hook = renderHook(() => useWorkerOperationalState('A'), { wrapper });
  await waitFor(() => expect(hook.result.current.data?.worker_id).toBe('worker-A'));
  client.setQueryData(['active-booking', 'A'], { id: 'old-job' }); client.setQueryData(['worker-earned-totals', 'A'], { total: 1000 });
  h.read.mockResolvedValue(state('current', 'worker-new')); await act(async () => { await hook.result.current.refetch(); });
  await waitFor(() => expect(h.stop).toHaveBeenCalledOnce());
  expect(client.getQueryData(['active-booking', 'A'])).toBeUndefined(); expect(client.getQueryData(['worker-earned-totals', 'A'])).toBeUndefined();
  hook.unmount(); client.clear();
});
it('delayed old account replies do not become the switched account identity', async () => {
  let release!: (reply: unknown) => void; h.read.mockImplementation((id: string) => id === 'A' ? new Promise(r => { release = r; }) : Promise.resolve(state('current', 'worker-B')));
  const { client, wrapper } = setup(); const hook = renderHook(({ id }) => useWorkerOperationalState(id), { wrapper, initialProps: { id: 'A' } });
  await waitFor(() => expect(h.read).toHaveBeenCalledWith('A')); hook.rerender({ id: 'B' });
  await waitFor(() => expect(hook.result.current.data?.worker_id).toBe('worker-B'));
  await act(async () => { release(state('reauthentication_required')); });
  expect(hook.result.current.data?.worker_id).toBe('worker-B'); expect(h.stop).not.toHaveBeenCalled(); hook.unmount(); client.clear();
});
