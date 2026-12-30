import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  let uid = ""; const q = { select: () => q, eq: (_c: string, id: string) => { uid = id; return q; }, abortSignal: () => q, maybeSingle: () => h.read(uid) }; return q;
} } }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@/lib/workerOperationalState", () => ({ isConfirmedOperationalWorkerId: () => true, readCurrentOperationalWorkerId: async (id: string) => `w${id}` }));
import { useWorkerProfile } from "../useWorkerProfile";
import { setStartupAccount, invalidateStartupAccount } from "@/lib/startupSession";
import { clearStartupCache, readStartupCache } from "@/lib/startupCache";
import { forgetOwnWorker } from "@/lib/ownWorker";
beforeEach(() => { localStorage.clear(); setStartupAccount(undefined); forgetOwnWorker(); h.read.mockReset(); });
afterEach(() => { setStartupAccount(undefined); vi.useRealTimers(); });
const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
};
it("ignores a delayed A profile after switching to B, even if transport ignores cancellation", async () => {
  setStartupAccount("a"); let releaseA!: (data: unknown) => void;
  h.read.mockImplementation((uid: string) => uid === "a" ? new Promise(r => { releaseA = r; }) : Promise.resolve({ data: { id: "wb", full_name: "B" }, error: null }));
  const { client, wrapper } = setup();
  const hook = renderHook(({ uid }) => useWorkerProfile(uid), { wrapper, initialProps: { uid: "a" } });
  await waitFor(() => expect(h.read).toHaveBeenCalledWith("a"));
  setStartupAccount("b"); forgetOwnWorker(); clearStartupCache(); hook.rerender({ uid: "b" });
  await waitFor(() => expect(hook.result.current.worker?.id).toBe("wb"));
  await act(async () => { releaseA({ data: { id: "wa", full_name: "A" }, error: null }); });
  expect(hook.result.current.worker?.id).toBe("wb");
  expect(readStartupCache("worker-profile", "a", 60_000)).toBeUndefined();
  hook.unmount(); client.clear();
});
it("logout blocks late profile writes even when the same worker logs in again", async () => {
  setStartupAccount("a"); let release!: (data: unknown) => void;
  h.read.mockReturnValue(new Promise(r => { release = r; }));
  const { client, wrapper } = setup(); const hook = renderHook(() => useWorkerProfile("a"), { wrapper });
  await waitFor(() => expect(h.read).toHaveBeenCalled());
  invalidateStartupAccount(); clearStartupCache(); forgetOwnWorker(); setStartupAccount("a");
  await act(async () => { release({ data: { id: "wa", full_name: "old" }, error: null }); });
  expect(readStartupCache("worker-profile", "a", 60_000)).toBeUndefined();
  expect(hook.result.current.worker).toBeNull(); hook.unmount(); client.clear();
});
it("a stalled profile stops loading at the deadline instead of blocking indefinitely", async () => {
  vi.useFakeTimers(); h.read.mockReturnValue(new Promise(() => {}));
  const { client, wrapper } = setup(); const hook = renderHook(() => useWorkerProfile("a"), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(6_001); });
  expect(hook.result.current.loading).toBe(false); expect(h.read).toHaveBeenCalledTimes(1);
  hook.unmount(); client.clear();
});