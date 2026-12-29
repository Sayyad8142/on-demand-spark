import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({
  remove: vi.fn(), persist: vi.fn(), reload: vi.fn(), get: vi.fn(), refresh: vi.fn(),
  add: vi.fn(), callback: undefined as undefined | ((s: { isActive: boolean }) => Promise<void>),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/app", () => ({ App: { addListener: h.add } }));
vi.mock("@/lib/capacitorStorage", () => ({ reloadSessionFromStorage: h.reload, forcePersistSession: h.persist }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: h.get, refreshSession: h.refresh } } }));
import { useAppState } from "../useAppState";
beforeEach(() => {
  vi.clearAllMocks(); h.callback = undefined;
  h.add.mockImplementation(async (_name: string, cb: typeof h.callback) => { h.callback = cb; return { remove: h.remove }; });
  h.get.mockResolvedValue({ data: { session: { expires_at: Date.now() / 1000 + 3600 } } });
});
afterEach(cleanup);
it("removes a bridge listener that resolves after its owner unmounts", async () => {
  let resolve!: (v: { remove: typeof h.remove }) => void;
  h.add.mockImplementation((_name: string, cb: typeof h.callback) => { h.callback = cb; return new Promise(r => { resolve = r; }); });
  const hook = renderHook(() => useAppState()); hook.unmount();
  await act(async () => { resolve({ remove: h.remove }); });
  expect(h.remove).toHaveBeenCalledOnce();
  await act(async () => { await h.callback?.({ isActive: true }); await h.callback?.({ isActive: false }); });
  expect(h.get).not.toHaveBeenCalled(); expect(h.persist).not.toHaveBeenCalled();
});
it("keeps foreground session checks and background persistence unchanged while mounted", async () => {
  const hook = renderHook(() => useAppState());
  await waitFor(() => expect(h.add).toHaveBeenCalledOnce());
  await act(async () => { await h.callback?.({ isActive: true }); await h.callback?.({ isActive: false }); });
  expect(h.reload).toHaveBeenCalledOnce(); expect(h.get).toHaveBeenCalledOnce();
  expect(h.refresh).not.toHaveBeenCalled(); expect(h.persist).toHaveBeenCalledOnce();
  hook.unmount(); expect(h.remove).toHaveBeenCalledOnce();
});