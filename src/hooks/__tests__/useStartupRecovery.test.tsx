import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useStartupRecovery } from "../useStartupRecovery";
import { setStartupAccount, STARTUP_AUTH_RECOVERED } from "@/lib/startupSession";
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
beforeEach(() => { vi.useFakeTimers(); setStartupAccount(undefined); });
afterEach(() => { vi.useRealTimers(); setStartupAccount(undefined); });
const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
};
const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
describe("finite shared startup recovery", () => {
  it("recovers a transient server failure without a worker closing the app", async () => {
    const read = vi.fn().mockRejectedValueOnce(Error("temporary server failure")).mockResolvedValue("worker");
    const { client, wrapper } = setup();
    const hook = renderHook(() => { useStartupRecovery("a"); return useQuery({ queryKey: ["worker-profile", "a"], queryFn: read }); }, { wrapper });
    await tick(); await tick(2_001); await tick();
    expect(hook.result.current.data).toBe("worker"); expect(read).toHaveBeenCalledTimes(2);
    hook.unmount(); client.clear();
  });
  it("stops after two retries and cleans its listeners and timers", async () => {
    const read = vi.fn().mockRejectedValue(Error("offline server"));
    const { client, wrapper } = setup();
    const hook = renderHook(() => { useStartupRecovery("a"); useStartupRecovery("a"); return useQuery({ queryKey: ["worker-profile", "a"], queryFn: read }); }, { wrapper });
    await tick(); await tick(2_001); await tick(5_001); await tick(100_000);
    expect(read).toHaveBeenCalledTimes(3);
    hook.unmount(); window.dispatchEvent(new Event("online")); await tick(10_000);
    expect(read).toHaveBeenCalledTimes(3); client.clear();
  });
  it.each(["online", "visibilitychange", STARTUP_AUTH_RECOVERED])("recovers on %s after the finite retry budget is exhausted", async event => {
    const read = vi.fn().mockRejectedValue(Error("failure"));
    const { client, wrapper } = setup();
    const hook = renderHook(() => { useStartupRecovery("a"); return useQuery({ queryKey: ["active-worker-id", "a"], queryFn: read }); }, { wrapper });
    await tick(); await tick(2_001); await tick(5_001);
    read.mockResolvedValue("wa");
    await act(async () => { if (event === "visibilitychange") document.dispatchEvent(new Event(event)); else window.dispatchEvent(new CustomEvent(event, { detail: { userId: "a" } })); });
    await tick(); expect(hook.result.current.data).toBe("wa"); expect(read).toHaveBeenCalledTimes(4);
    hook.unmount(); client.clear();
  });
});