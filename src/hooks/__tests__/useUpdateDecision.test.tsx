import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ read: vi.fn(), available: vi.fn(), installed: vi.fn(), resume: undefined as undefined | ((state: { isActive: boolean }) => void), remove: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" } }));
vi.mock("@capacitor/app", () => ({ App: { addListener: async (_: string, listener: typeof mocks.resume) => { mocks.resume = listener; return { remove: mocks.remove }; } } }));
vi.mock("@/lib/installedVersion", () => ({ loadInstalledVersion: mocks.installed }));
vi.mock("@/lib/workerStore", () => ({ confirmWorkerStoreAvailability: mocks.available }));
vi.mock("@/lib/appHealthLog", () => ({ logAppHealth: vi.fn() }));
vi.mock("@/lib/updateRuntime", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/updateRuntime")>(), readPublicUpdateDecision: mocks.read }));
import { useUpdateDecision } from "../useUpdateDecision";
import { UPDATE_CHECK_INTERVAL_MS, UPDATE_DECISION_MAX_AGE_MS } from "@/lib/updateRuntime";

const force = { contract_version: 1, decision: "force", app: "worker", platform: "android", installed_build: 104, min_build: 105, latest_build: 106, latest_version: "10.0.06" };
beforeEach(() => {
  vi.clearAllMocks(); mocks.resume = undefined; localStorage.clear();
  mocks.read.mockResolvedValue(force); mocks.available.mockResolvedValue(true);
  mocks.installed.mockResolvedValue({ source: "native", platform: "android", build: 104, version: "10.0.04" });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const start = (status: string | null = null) => renderHook(({ status }) => useUpdateDecision(status, false, { bookingLoaded: true, pathname: "/auth" }), { initialProps: { status } });

describe("Update Manager launch, resume and ongoing synchronization", () => {
  it("dismissal survives refresh and duplicate active events, but a genuine reopen resets it", async () => {
    const hook = start(); await waitFor(() => expect(hook.result.current.mode).toBe("force"));
    act(() => hook.result.current.dismissForce());
    expect(hook.result.current.mode).toBe("none");
    await act(async () => { await hook.result.current.refresh(); mocks.resume?.({ isActive: true }); });
    expect(hook.result.current.mode).toBe("none");
    act(() => mocks.resume?.({ isActive: false }));
    act(() => mocks.resume?.({ isActive: true }));
    await waitFor(() => expect(hook.result.current.mode).toBe("force"));
    expect(hook.result.current.sessionEpoch).toBe(1);
  });
  it("incoming offers and active booking routes always defer the prompt", async () => {
    const hook = renderHook(({ offer }) => useUpdateDecision(null, offer, { bookingLoaded: true, pathname: "/home" }), { initialProps: { offer: true } });
    await waitFor(() => expect(hook.result.current.mode).toBe("force_deferred"));
    hook.rerender({ offer: false }); expect(hook.result.current.mode).toBe("force");
  });
  it("checks on signed-out launch and removes mandatory immediately after Admin OFF", async () => {
    const hook = start();
    await waitFor(() => expect(hook.result.current.mode).toBe("force"));
    expect(mocks.read).toHaveBeenCalledWith("android", 104, "10.0.04");
    mocks.read.mockResolvedValue({ ...force, decision: "none" });
    await act(async () => { await hook.result.current.refresh(); });
    expect(hook.result.current.mode).toBe("none");
  });
  it("foreground resume reads the actual installed build again", async () => {
    const hook = start(); await waitFor(() => expect(hook.result.current.mode).toBe("force"));
    mocks.installed.mockResolvedValue({ source: "native", platform: "android", build: 106, version: "10.0.06" });
    mocks.read.mockResolvedValue({ ...force, installed_build: 106, decision: "none" });
    act(() => mocks.resume?.({ isActive: true }));
    await waitFor(() => expect(hook.result.current.mode).toBe("none"));
    expect(mocks.read).toHaveBeenLastCalledWith("android", 106, "10.0.06");
    hook.unmount(); expect(mocks.remove).toHaveBeenCalledOnce();
  });
  it("checks periodically without requiring navigation or login", async () => {
    vi.useFakeTimers();
    const hook = start(); await act(async () => {});
    expect(hook.result.current.mode).toBe("force");
    mocks.read.mockResolvedValue({ ...force, decision: "none" });
    await act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS); });
    expect(hook.result.current.mode).toBe("none");
    expect(mocks.read).toHaveBeenCalledTimes(2);
  });
  it('does not poll native background even when the WebView still reports visible', async () => {
    vi.useFakeTimers();
    const hook = start(); await act(async () => {});
    expect(mocks.read).toHaveBeenCalledTimes(1);
    act(() => { mocks.resume?.({ isActive: false }); window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS * 2); });
    expect(mocks.read).toHaveBeenCalledTimes(1);
    await act(async () => { mocks.resume?.({ isActive: true }); });
    expect(mocks.read).toHaveBeenCalledTimes(2); hook.unmount();
  });
  it("API failure or loss of internet removes stale mandatory blocking", async () => {
    const hook = start(); await waitFor(() => expect(hook.result.current.mode).toBe("force"));
    mocks.read.mockRejectedValue(new Error("offline"));
    await act(async () => { await hook.result.current.refresh(); });
    expect(hook.result.current.mode).toBe("none");
    mocks.read.mockResolvedValue(force);
    await act(async () => { await hook.result.current.refresh(); });
    expect(hook.result.current.mode).toBe("force");
    act(() => window.dispatchEvent(new Event("offline")));
    expect(hook.result.current.mode).toBe("none");
  });
  it("required store build must be installable before blocking", async () => {
    mocks.available.mockResolvedValue(false);
    const hook = start(); await waitFor(() => expect(mocks.available).toHaveBeenCalled());
    expect(hook.result.current.mode).toBe("none");
  });
  it("keeps active work uninterrupted then enforces mandatory after completion", async () => {
    const hook = start("started"); await waitFor(() => expect(hook.result.current.mode).toBe("force_deferred"));
    hook.rerender({ status: "completed" });
    expect(hook.result.current.mode).toBe("force");
  });
  it("expired decisions cannot remain blocked while subsequent checks are unavailable", async () => {
    vi.useFakeTimers();
    const hook = start(); await act(async () => {});
    mocks.read.mockImplementation(() => new Promise(() => {}));
    await act(async () => { await vi.advanceTimersByTimeAsync(UPDATE_DECISION_MAX_AGE_MS); });
    expect(hook.result.current.mode).toBe("none");
  });
});