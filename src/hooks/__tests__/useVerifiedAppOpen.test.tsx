import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const rpc = vi.fn();
const getSession = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a), auth: { getSession: () => getSession() } } }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@capacitor/app", () => ({ App: { addListener: vi.fn() } }));

import { useVerifiedAppOpen } from "../useVerifiedAppOpen";

describe("useVerifiedAppOpen", () => {
  beforeEach(() => { rpc.mockReset(); getSession.mockReset(); getSession.mockResolvedValue({ data: { session: { user: { id: "u1" } } } }); rpc.mockResolvedValue({ data: { success: true }, error: null }); });

  it("records a foreground cold start once, debounced", async () => {
    const { rerender } = renderHook(() => useVerifiedAppOpen("u1"));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("record_verified_app_open"));
    document.dispatchEvent(new Event("visibilitychange"));
    rerender();
    await Promise.resolve();
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("never records for guests or without a login", async () => {
    renderHook(() => useVerifiedAppOpen(undefined));
    renderHook(() => useVerifiedAppOpen("u1", true));
    await Promise.resolve();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("skips when the session belongs to another account", async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: "other" } } } });
    renderHook(() => useVerifiedAppOpen("u1"));
    await waitFor(() => expect(getSession).toHaveBeenCalled());
    expect(rpc).not.toHaveBeenCalled();
  });
  it("retries after the connection returns, bounded", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "offline" } });
    renderHook(() => useVerifiedAppOpen("u1"));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  });
});
