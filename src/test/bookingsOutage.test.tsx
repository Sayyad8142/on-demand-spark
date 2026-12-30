vi.mock("@/lib/workerOperationalState", () => ({ isConfirmedOperationalWorkerId: () => true, readCurrentOperationalWorkerId: async () => `worker-${h.account}` }));
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ account: 'a', load: vi.fn(), legacy: vi.fn(), from: vi.fn(), observer: null as null | ((rows: { isIntersecting: boolean }[]) => void) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: h.account } }) }));
vi.mock('@/components/WorkerRankCard', () => ({ default: () => null }));
vi.mock('@/hooks/useWorkerPayouts', () => ({ useWorkerPayouts: h.legacy }));
vi.mock('@/hooks/usePayoutInfoV1', () => ({ usePayoutInfoV1: () => ({ data: null }) }));
vi.mock('@/lib/bookingRatings', () => ({ fetchBookingRatings: async () => new Map(), RATING_TAG_LABELS: {} }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => {
  h.from(table);
  const q = { select: () => q, eq: () => q, in: () => q, order: () => q, range: () => h.load(),
    maybeSingle: async () => ({ data: { id: `worker-${h.account}` }, error: null }),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve) };
  return q;
} } }));
import Bookings from '@/pages/Bookings';
import { setStartupAccount } from '@/lib/startupSession';
import { forgetOwnWorker } from '@/lib/ownWorker';
beforeEach(() => {
  h.account = 'a'; h.load.mockReset(); h.from.mockClear(); h.legacy.mockClear();
  h.observer = null;
  localStorage.clear(); setStartupAccount('a'); forgetOwnWorker();
  vi.stubGlobal('IntersectionObserver', class { constructor(callback: typeof h.observer) { h.observer = callback; } observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); setStartupAccount(undefined); forgetOwnWorker(); });
const row = (id: string) => ({ id, status: 'cancelled', service_type: 'maid', flat_no: id, community: 'Test Community', created_at: new Date().toISOString() });
function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><Bookings /></MemoryRouter></QueryClientProvider>);
}
it('first-load outage shows retry rather than empty history or invented money', async () => {
  h.load.mockResolvedValue({ data: null, error: { message: 'connection timeout' } }); open();
  await screen.findByRole('alert');
  expect(screen.queryByText('No jobs yet')).toBeNull();
  expect(screen.queryByText('₹0')).toBeNull();
  h.load.mockResolvedValue({ data: [], error: null });
  fireEvent.click(screen.getByRole('button', { name: /^Try again$/ }));
  await screen.findByText('No jobs yet');
});
it('preserves successful history on refresh outage and removes unused ledger/count requests', async () => {
  h.load.mockResolvedValue({ data: [row('1234')], error: null }); open();
  await screen.findByText('Flat 1234');
  h.load.mockResolvedValue({ data: null, error: { message: 'outage' } });
  fireEvent.click(screen.getByRole('button', { name: /^Refresh$/ }));
  await screen.findByRole('alert');
  expect(screen.getByText('Flat 1234')).toBeVisible();
  expect(h.legacy).not.toHaveBeenCalled();
  expect(h.from.mock.calls.filter(([table]) => table === 'bookings')).toHaveLength(2);
});
it('stops automatic pagination retries after a failed page until deliberate refresh', async () => {
  h.load.mockResolvedValueOnce({ data: Array.from({ length: 15 }, (_, i) => row(String(i))), error: null }).mockResolvedValue({ data: null, error: { message: 'outage' } }); open();
  await waitFor(() => expect(h.observer).toBeTypeOf('function'));
  act(() => h.observer?.([{ isIntersecting: true }]));
  await screen.findByRole('alert');
  act(() => { for (let i = 0; i < 20; i++) h.observer?.([{ isIntersecting: true }]); });
  expect(h.load).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('No jobs yet')).toBeNull();
});
it('hides A history immediately when B logs in, including while B is loading', async () => {
  h.load.mockResolvedValueOnce({ data: [row('1234')], error: null }).mockReturnValue(new Promise(() => {}));
  const view = open(); await screen.findByText('Flat 1234');
  h.account = 'b'; setStartupAccount('b'); forgetOwnWorker();
  view.rerender(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Bookings /></MemoryRouter></QueryClientProvider>);
  expect(screen.queryByText('Flat 1234')).toBeNull();
});
