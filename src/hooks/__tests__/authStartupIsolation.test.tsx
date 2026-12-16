import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ callback: undefined as undefined | ((event: string, session: unknown) => void), repair: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session: null }, error: null }),
  onAuthStateChange: (cb: typeof h.callback) => { h.callback = cb; return { data: { subscription: { unsubscribe: vi.fn() } } }; },
} } }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@/services/pushRepairCoordinator", () => ({ triggerAutomaticPushRepair: h.repair }));
vi.mock("@/lib/capacitorStorage", () => ({ capacitorStorage: { setItem: vi.fn(), removeItem: vi.fn() }, reloadSessionFromStorage: vi.fn(), getStorageCacheDebug: vi.fn(), forcePersistSession: vi.fn() }));
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { setStartupAccount } from "@/lib/startupSession";
beforeEach(() => { vi.useFakeTimers(); setStartupAccount(undefined); h.callback = undefined; h.repair.mockReset(); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); setStartupAccount(undefined); });
it("obsolete deferred auth token-repair work cannot run for A after switching to B", async () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><AuthProvider>{children}</AuthProvider></QueryClientProvider>;
  const hook = renderHook(() => useAuth(), { wrapper });
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  const session = (id: string) => ({ user: { id }, access_token: "synthetic", refresh_token: "synthetic", expires_at: Date.now() / 1000 + 3600 });
  await act(async () => { h.callback?.("SIGNED_IN", session("a")); await vi.advanceTimersByTimeAsync(500); });
  await act(async () => { h.callback?.("SIGNED_IN", session("b")); await vi.advanceTimersByTimeAsync(1501); });
  expect(hook.result.current.user?.id).toBe("b");
  expect(h.repair).toHaveBeenCalledTimes(1); expect(h.repair).toHaveBeenCalledWith("b", "auth-signed_in");
  hook.unmount(); client.clear();
});