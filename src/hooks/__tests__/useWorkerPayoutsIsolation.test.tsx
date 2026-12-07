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