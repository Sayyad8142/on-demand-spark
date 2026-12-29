import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ read: vi.fn(), payout: vi.fn(), remove: vi.fn(), foreground: null as null | ((state: { isActive: boolean }) => void) }));
vi.mock("@/lib/bankSelfService", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/bankSelfService")>(), readMyBankDetails: h.read }));
vi.mock("@/lib/payoutV2Status", () => ({ readMyPayoutV2Status: h.payout }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/app", () => ({ App: { addListener: async (_: string, cb: typeof h.foreground) => { h.foreground = cb; return { remove: h.remove }; } } }));
import { useBankDetails } from "../useBankDetails";
import { readMyPayoutV2Status } from "@/lib/payoutV2Status";
import { refreshPayoutReads } from "@/lib/payoutRefresh";
const none = { status: "none", canEdit: true, failureReason: null, accountHolderName: null, accountNumberMasked: null, ifsc: null, bankName: null };
function setup(id: string | null = "worker-a", watchPending = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, ...renderHook(({ account }) => useBankDetails(account,watchPending), { wrapper, initialProps: { account: id } }) };
}
beforeEach(() => { vi.clearAllMocks(); h.foreground = null; h.read.mockResolvedValue(none); h.payout.mockResolvedValue({ bankEligible: false, holdReason: null }); });
afterEach(() => { cleanup(); onlineManager.setOnline(true); Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
describe("shared own bank status", () => {
  it('known offline starts unavailable instead of indefinitely pending and reconnects without making offline calls', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }); onlineManager.setOnline(false);
    const hook = setup();
    await waitFor(() => expect(hook.result.current.unavailable).toBe(true));
    expect(hook.result.current.loading).toBe(false); expect(h.read).not.toHaveBeenCalled(); expect(h.payout).not.toHaveBeenCalled();
    await act(async () => { Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); onlineManager.setOnline(true); });
    await waitFor(() => expect(hook.result.current.bank?.status).toBe('none'));
    expect(hook.result.current.unavailable).toBe(false); hook.unmount(); hook.client.clear();
  });
  it("registration alone never confirms payout eligibility", async () => {
    h.read.mockResolvedValue({ ...none, setup: "registered", status: "pending" });
    const hook = setup();
    await waitFor(() => expect(hook.result.current.bank?.payoutEligible).toBe(false));
    h.payout.mockResolvedValue({ bankEligible: true });
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.bank?.payoutEligible).toBe(true));
    h.payout.mockResolvedValue(null);
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.unavailable).toBe(true));
    expect(hook.result.current.bank?.payoutEligible).toBe(true);
  });
  it("provider-confirmed payout failure opens correction even for a registered bank", async () => {
    h.read.mockResolvedValue({ ...none, setup: "registered", status: "pending", canEdit: true });
    h.payout.mockResolvedValue({ bankEligible: false, holdReason: "Correction Required: Invalid account" });
    const hook = setup();
    await waitFor(() => expect(hook.result.current.bank).toMatchObject({ setup: "correction", canEdit: true, payoutEligible: false, failureReason: "Correction Required: Invalid account" }));
    h.payout.mockResolvedValue({ bankEligible: true, holdReason: null });
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.bank).toMatchObject({ setup: "registered", payoutEligible: true }));
  });
  it("publishes the server submission response to all observers for that worker", async () => {
    const hook = setup();
    await waitFor(() => expect(hook.result.current.bank?.status).toBe("none"));
    const pending = { ...none, status: "pending", accountNumberMasked: "XXXX9012" };
    act(() => hook.client.setQueryData(["my-bank-details", "worker-a"], pending));
    await waitFor(() => expect(hook.result.current.bank).toEqual(pending));
    expect(hook.client.getQueryData(["my-bank-details", "worker-b"])).toBeUndefined();
  });
  it("reads verification changes on Android foreground, but not background", async () => {
    const hook = setup();
    await waitFor(() => expect(hook.result.current.bank?.status).toBe("none"));
    h.read.mockResolvedValue({ ...none, status: "verified", canEdit: false });
    act(() => h.foreground?.({ isActive: false }));
    expect(h.read).toHaveBeenCalledOnce();
    act(() => h.foreground?.({ isActive: true }));
    await waitFor(() => expect(hook.result.current.bank?.status).toBe("verified"));
    hook.unmount(); expect(h.remove).toHaveBeenCalledOnce();
  });
  it("does not show one worker's bank details after account switching", async () => {
    const hook = setup();
    await waitFor(() => expect(hook.result.current.bank?.status).toBe("none"));
    h.read.mockReturnValue(new Promise(() => {}));
    hook.rerender({ account: "worker-b" });
    expect(hook.result.current.bank).toBeNull();
  });
  it("never requests bank details for a signed-out or guest account", () => {
    const hook = setup(null); expect(h.read).not.toHaveBeenCalled(); expect(hook.result.current.bank).toBeNull();
  });
  it("keeps confirmed bank information during an outage and recovers without inventing missing details", async () => {
    h.read.mockResolvedValue({ ...none, setup: 'registered', status: 'pending', accountNumberMasked: 'XXXX9012' });
    const hook = setup();
    await waitFor(() => expect(hook.result.current.bank?.accountNumberMasked).toBe('XXXX9012'));
    h.read.mockResolvedValue(null);
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.unavailable).toBe(true));
    expect(hook.result.current.bank?.accountNumberMasked).toBe('XXXX9012');
    h.read.mockResolvedValue({ ...none, setup: 'registered', status: 'pending', accountNumberMasked: 'XXXX3456' });
    await act(async () => { await hook.result.current.refetch(); });
    await waitFor(() => expect(hook.result.current.unavailable).toBe(false));
    expect(hook.result.current.bank?.accountNumberMasked).toBe('XXXX3456');
  });
  it("shares the concurrent payout read with Bank Account Details and refreshes both after financial events", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    h.payout.mockResolvedValue({ bankEligible: false, holdReason: null });
    const hook = renderHook(() => {
      const bank = useBankDetails("worker-a");
      const payout = useQuery({ queryKey: ["payout-v2-status", "worker-a"], queryFn: () => readMyPayoutV2Status(), staleTime: 30_000, retry: false });
      return { bank, payout };
    }, { wrapper });
    await waitFor(() => expect(hook.result.current.bank.bank?.payoutEligible).toBe(false));
    expect(h.payout).toHaveBeenCalledOnce();
    h.payout.mockResolvedValue({ bankEligible: true, holdReason: null });
    await act(async () => { await refreshPayoutReads(client); });
    await waitFor(() => expect(hook.result.current.bank.bank?.payoutEligible).toBe(true));
    expect(hook.result.current.payout.data?.bankEligible).toBe(true);
    expect(h.payout).toHaveBeenCalledTimes(2);
    hook.unmount(); client.clear();
  });
  it("a bank recheck never treats a recent payout display cache as fresh server evidence", async () => {
    const hook = setup();
    await waitFor(() => expect(hook.result.current.bank?.payoutEligible).toBe(false));
    h.payout.mockResolvedValue({ bankEligible: true, holdReason: null });
    await act(async () => { await hook.result.current.refetch(); });
    expect(h.payout).toHaveBeenCalledTimes(2);
    expect(hook.client.getQueryData(["payout-v2-status", "worker-a"])).toMatchObject({ bankEligible: true });
    expect(hook.client.getQueryData(["payout-v2-status", "worker-b"])).toBeUndefined();
  });
});
it('does not poll pending bank status on Home but keeps explicit bank-screen polling', async () => {
  vi.useFakeTimers();h.read.mockResolvedValue({ ...none, setup: 'registered', status: 'pending' });
  const home=setup();await act(async()=>{await vi.advanceTimersByTimeAsync(100);});await act(async()=>{await vi.advanceTimersByTimeAsync(120000);});expect(h.read).toHaveBeenCalledTimes(1);home.unmount();
  h.read.mockClear();const bankScreen=setup('worker-a',true);await act(async()=>{await vi.advanceTimersByTimeAsync(100);});await act(async()=>{await vi.advanceTimersByTimeAsync(60100);});expect(h.read).toHaveBeenCalledTimes(2);bankScreen.unmount();vi.useRealTimers();
});
