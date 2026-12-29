import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
const load = vi.hoisted(() => vi.fn());
vi.mock("@/lib/workerPayoutsApi", () => ({ fetchAllWorkerPayouts: load }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: vi.fn() } }));
import { useWorkerPayouts } from "@/hooks/useWorkerPayouts";

it("never displays the previous worker's rows or late reads after account switching", async () => {
  let oldResolve: (v: unknown) => void = () => {};
  load.mockImplementation((id: string) => id === "A" ? new Promise(r => { oldResolve = r; }) : Promise.resolve([{ id: "B-payout" }]));
  const { result, rerender } = renderHook(({ worker }) => useWorkerPayouts(worker), { initialProps: { worker: "A" } });
  rerender({ worker: "B" });
  await waitFor(() => expect(result.current.payouts).toEqual([{ id: "B-payout" }]));
  await act(async () => { oldResolve([{ id: "A-payout" }]); });
  expect(result.current.payouts).toEqual([{ id: "B-payout" }]);
});
it('shares concurrent payout refreshes without clearing previously confirmed money during an outage', async () => {
  load.mockReset(); load.mockResolvedValueOnce([{ id: 'verified-payout', payout_amount: 500 }]);
  const hook = renderHook(() => useWorkerPayouts('A'));
  await waitFor(() => expect(hook.result.current.payouts).toEqual([{ id: 'verified-payout', payout_amount: 500 }]));
  let fail!: (error: Error) => void;
  load.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
  let pending!: Promise<unknown>;
  act(() => { pending = Promise.all(Array.from({ length: 20 }, () => hook.result.current.refresh())); });
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  await act(async () => { fail(new Error('unavailable')); await pending; });
  expect(hook.result.current.payouts).toEqual([{ id: 'verified-payout', payout_amount: 500 }]);
  expect(hook.result.current.error).toBe('load_failed'); hook.unmount();
});