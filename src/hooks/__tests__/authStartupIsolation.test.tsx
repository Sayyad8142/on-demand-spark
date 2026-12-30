import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ callback: undefined as undefined | ((event: string, session: unknown) => void), repair: vi.fn(), stored: null as unknown, sessionError: null as unknown, refresh: vi.fn(), signout: vi.fn(), write: vi.fn(), remove: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session: h.stored }, error: h.sessionError }),
  refreshSession: h.refresh,
  signOut: h.signout,
  onAuthStateChange: (cb: typeof h.callback) => { h.callback = cb; return { data: { subscription: { unsubscribe: vi.fn() } } }; },
} } }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@/services/pushRepairCoordinator", () => ({ triggerAutomaticPushRepair: h.repair }));
vi.mock("@/lib/capacitorStorage", () => ({ capacitorStorage: { setItem: h.write, removeItem: h.remove }, reloadSessionFromStorage: vi.fn(), getStorageCacheDebug: vi.fn(), forcePersistSession: vi.fn() }));
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { setStartupAccount } from "@/lib/startupSession";
beforeEach(() => { vi.useFakeTimers(); setStartupAccount(undefined); h.callback = undefined; h.repair.mockReset(); h.stored = null; h.sessionError = null; h.refresh.mockReset(); h.signout.mockReset(); h.write.mockReset(); h.remove.mockReset(); h.signout.mockResolvedValue({ error: null }); localStorage.clear(); });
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
const syntheticSession = (id: string, seconds = 3600) => ({ user: { id }, access_token: 'synthetic', refresh_token: 'synthetic', expires_at: Date.now() / 1000 + seconds });
function mountAuth() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><AuthProvider>{children}</AuthProvider></QueryClientProvider>;
  return { client, ...renderHook(() => useAuth(), { wrapper }) };
}
it('deferred SIGNED_OUT cleanup cannot clear a newer account adopted before the timer runs', async () => {
  const hook = mountAuth();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  await act(async () => {
    h.callback?.('SIGNED_IN', syntheticSession('a'));
    h.callback?.('SIGNED_OUT', null);
    h.callback?.('SIGNED_IN', syntheticSession('b'));
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(hook.result.current.user?.id).toBe('b');
  expect(h.remove).not.toHaveBeenCalled(); hook.unmount(); hook.client.clear();
});
it('an expired stored session survives a transport refresh failure as unavailable, never unregistered', async () => {
  h.stored = syntheticSession('a', -100);
  h.refresh.mockResolvedValue({ data: { session: null }, error: { message: 'Network request failed' } });
  const hook = mountAuth();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(hook.result.current.user?.id).toBe('a');
  expect(hook.result.current.authUnavailable).toBe(true);
  expect(h.remove).not.toHaveBeenCalled(); hook.unmount(); hook.client.clear();
});
it('initial auth read failure offers recovery and online retries without creating a login', async () => {
  h.sessionError = { message: 'connection timeout' };
  const hook = mountAuth();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(hook.result.current.authUnavailable).toBe(true);
  expect(hook.result.current.user).toBeNull();
  h.sessionError = null;
  await act(async () => { window.dispatchEvent(new Event('online')); await vi.advanceTimersByTimeAsync(0); });
  expect(hook.result.current.authUnavailable).toBe(false); hook.unmount(); hook.client.clear();
});
it('an old explicit logout cannot clear B while its sign-out request is stalled', async () => {
  const hook = mountAuth();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); h.callback?.('SIGNED_IN', syntheticSession('a')); });
  let finish!: () => void;
  h.signout.mockImplementation(() => new Promise(resolve => { finish = () => { h.callback?.('SIGNED_OUT', null); resolve({ error: null }); }; }));
  let logout!: Promise<void>;
  await act(async () => { logout = hook.result.current.signOut(); await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { await vi.waitFor(() => expect(h.signout).toHaveBeenCalledOnce()); });
  await act(async () => { h.callback?.('SIGNED_IN', syntheticSession('b')); await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { finish(); await logout; await vi.advanceTimersByTimeAsync(0); });
  expect(hook.result.current.user?.id).toBe('b'); hook.unmount(); hook.client.clear();
});
it('a late refresh from the same account cannot undo its explicit logout', async () => {
  const hook = mountAuth();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); h.callback?.('SIGNED_IN', syntheticSession('a')); });
  let finish!: () => void;
  h.signout.mockImplementation(() => new Promise(resolve => { finish = () => { h.callback?.('SIGNED_OUT', null); resolve({ error: null }); }; }));
  let pending!: Promise<void>;
  await act(async () => { pending = hook.result.current.signOut(); await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { await vi.waitFor(() => expect(h.signout).toHaveBeenCalledOnce()); h.callback?.('TOKEN_REFRESHED', syntheticSession('a')); });
  expect(hook.result.current.user).toBeNull();
  await act(async () => { finish(); await pending; await vi.advanceTimersByTimeAsync(0); });
  expect(hook.result.current.user).toBeNull(); hook.unmount(); hook.client.clear();
});it('fresh same-account OTP sign-in wakes operational recovery instead of retaining a stale refusal', async () => {
  const recovered = vi.fn(); window.addEventListener('startupAuthRecovered', recovered);
  const hook = mountAuth();
  try {
    await act(async () => { await vi.advanceTimersByTimeAsync(0); h.callback?.('SIGNED_IN', { ...syntheticSession('a'), access_token: 'old-session-token' }); await vi.advanceTimersByTimeAsync(0); });
    recovered.mockClear();
    await act(async () => { h.callback?.('SIGNED_IN', { ...syntheticSession('a'), access_token: 'fresh-otp-session-token' }); await vi.advanceTimersByTimeAsync(0); });
    expect(recovered).toHaveBeenCalledOnce();
    expect(recovered.mock.calls[0][0].detail).toEqual({ userId: 'a' });
    expect(hook.result.current.user?.id).toBe('a'); expect(h.signout).not.toHaveBeenCalled();
  } finally { window.removeEventListener('startupAuthRecovered', recovered); hook.unmount(); hook.client.clear(); }
});
