import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ status: vi.fn(), approval: vi.fn(), slots: vi.fn(), invoke: vi.fn(), toast: vi.fn(), changed: null as null | ((payload: { new: unknown }) => void) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock('@/lib/ownWorker', () => ({ readOwnWorkerStatus: h.status }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: (table: string) => { const q = { select: () => q, eq: () => q, single: () => h.approval(), then: (resolve: (v: unknown) => unknown) => h.slots().then(resolve) }; return q; },
  functions: { invoke: h.invoke },
  channel: () => ({ on(_event: string, _filter: unknown, callback: typeof h.changed) { h.changed = callback; return this; }, subscribe() { return this; } }), removeChannel: vi.fn(),
} }));
import { AvailabilityToggle } from '@/components/AvailabilityToggle';
const row = { is_available: false, approval_status: 'approved', availability_requires_approval: true };
beforeEach(() => { vi.clearAllMocks(); h.status.mockResolvedValue({ data: row, error: null }); h.approval.mockResolvedValue({ data: row, error: null }); h.slots.mockResolvedValue({ data: [{ slots: ['07:00:00'] }], error: null }); h.invoke.mockResolvedValue({ data: { ok: true }, error: null }); });
afterEach(cleanup);
it('approval outage never becomes pending approval and sends no availability mutation', async () => {
  render(<AvailabilityToggle workerId="worker-a" />);
  const toggle = await screen.findByRole('switch');
  h.approval.mockResolvedValue({ data: null, error: { message: 'outage' } });
  fireEvent.click(toggle);
  await waitFor(() => expect(h.toast).toHaveBeenCalled());
  expect(h.toast.mock.calls.at(-1)?.[0].title).toBe('Could not reach Didi Now. Please try again.');
  expect(h.invoke).not.toHaveBeenCalled();
});
it('saved-slot outage cannot use an optimistic prop to authorize ON', async () => {
  render(<AvailabilityToggle workerId="worker-a" hasAvailabilitySlots />);
  const toggle = await screen.findByRole('switch');
  h.slots.mockResolvedValue({ data: null, error: { message: 'outage' } }); fireEvent.click(toggle);
  await waitFor(() => expect(h.toast).toHaveBeenCalled()); expect(h.invoke).not.toHaveBeenCalled();
});
it('rapid taps share one preflight and one explicit availability mutation', async () => {
  render(<AvailabilityToggle workerId="worker-a" />);
  const toggle = await screen.findByRole('switch');
  let finish!: (value: unknown) => void; h.approval.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  fireEvent.click(toggle); fireEvent.click(toggle); fireEvent.click(toggle);
  await waitFor(() => expect(h.approval).toHaveBeenCalledTimes(1)); finish({ data: row, error: null });
  await waitFor(() => expect(h.invoke).toHaveBeenCalledTimes(1));
});
it('unchanged availability fields on a heartbeat update trigger no new display read', async () => {
  render(<AvailabilityToggle workerId="worker-a" />); await screen.findByRole('switch');
  h.changed?.({ new: { ...row, last_heartbeat_at: new Date().toISOString() } });
  expect(h.status).toHaveBeenCalledTimes(1);
});