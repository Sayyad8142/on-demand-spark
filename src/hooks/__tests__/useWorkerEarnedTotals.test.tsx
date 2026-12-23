import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, vi, expect, beforeEach } from "vitest";
import type { ReactNode } from "react";
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/lib/workerEarnedTotals", () => ({ readWorkerEarnedTotals: mocks.read, WORKER_EARNED_TOTALS_KEY: "worker-earned-totals" }));
import { useWorkerEarnedTotals } from "../useWorkerEarnedTotals";
const total = (ledgerRevision: number, asOf = "2026-12-23T08:00:00Z") => ({ total: 1080, today: 100, week: 200, month: 300, ledgerRevision, asOf, source: "canonical" });
const start = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, ...renderHook(({ account }) => useWorkerEarnedTotals(account), { wrapper, initialProps: { account: "a" as string | null } }) };
};
beforeEach(() => mocks.read.mockReset());
describe("account-keyed canonical ledger revisions", () => {
  it("shares one read for the same account and retains revision in query state", async () => {
    mocks.read.mockResolvedValue(total(4)); const hook = start();
    await waitFor(() => expect(hook.result.current.data?.ledgerRevision).toBe(4));
    expect(hook.client.getQueryData(["worker-earned-totals", "a"])).toEqual(total(4));
    expect(mocks.read).toHaveBeenCalledTimes(1);
  });
  it.each([total(3), total(4, "2026-12-23T07:00:00Z"), { total: 100, today: 10, month: 10 }])("refuses revision or timestamp regression", async stale => {
    mocks.read.mockResolvedValue(total(4)); const hook = start();
    await waitFor(() => expect(hook.result.current.data?.ledgerRevision).toBe(4));
    mocks.read.mockResolvedValue(stale);
    await act(async () => { const r = await hook.result.current.refetch({ cancelRefetch: true }); expect(r.error?.message).toBe("earning_revision_stale"); });
    expect(hook.client.getQueryState(["worker-earned-totals", "a"])?.error?.message).toBe("earning_revision_stale");
    expect(hook.result.current.data?.ledgerRevision).toBe(4);
  });
  it("a new account has no previous-account amounts or revision floor", async () => {
    mocks.read.mockResolvedValue(total(10)); const hook = start();
    await waitFor(() => expect(hook.result.current.data?.ledgerRevision).toBe(10));
    mocks.read.mockResolvedValue({ ...total(1), total: 99 }); hook.rerender({ account: "b" });
    await waitFor(() => expect(hook.result.current.data?.ledgerRevision).toBe(1));
    expect(hook.result.current.data?.total).toBe(99);
  });
  it("signed-out queries do not issue a summary request", async () => {
    mocks.read.mockResolvedValue(total(4)); const hook = start();
    await waitFor(() => expect(hook.result.current.data?.ledgerRevision).toBe(4));
    const count = mocks.read.mock.calls.length; hook.rerender({ account: null });
    expect(hook.result.current.data).toBeUndefined(); expect(mocks.read).toHaveBeenCalledTimes(count);
  });
});