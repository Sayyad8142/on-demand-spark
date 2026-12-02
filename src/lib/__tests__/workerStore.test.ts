import { beforeEach, describe, expect, it, vi } from "vitest";
const bridge = vi.hoisted(() => ({ platform: "android", open: vi.fn(), availability: vi.fn(), lookup: vi.fn(), info: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => bridge.platform }, registerPlugin: () => ({ open: bridge.open, availability: bridge.availability }), CapacitorHttp: { get: bridge.lookup } }));
vi.mock("@capacitor/app", () => ({ App: { getInfo: bridge.info } }));
import { parseUpdateAnswer } from "../updateDecision";
import { openWorkerStore, confirmWorkerStoreAvailability, versionAtLeast } from "../workerStore";

describe("Worker Store opening", () => {
  beforeEach(() => { bridge.platform = "android"; bridge.open.mockReset(); bridge.availability.mockReset(); bridge.lookup.mockReset(); bridge.info.mockReset(); });
  it("opens the native bridge on the first tap, not a browser", async () => {
    bridge.open.mockResolvedValue({ destination: "play" });
    const browser = vi.spyOn(window, "open").mockImplementation(() => null);
    await openWorkerStore();
    expect(bridge.open).toHaveBeenCalledOnce();
    expect(browser).not.toHaveBeenCalled();
    browser.mockRestore();
  });
  it("coalesces double taps while the native action is pending", async () => {
    let finish: (() => void) | undefined;
    bridge.open.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    const first = openWorkerStore();
    const second = openWorkerStore();
    expect(second).toBe(first);
    expect(bridge.open).toHaveBeenCalledOnce();
    finish?.();
    await first;
  });
  it("bridge errors do not silently open Chrome and can be retried", async () => {
    bridge.open.mockRejectedValueOnce(new Error("bridge unavailable")).mockResolvedValueOnce({ destination: "play" });
    const browser = vi.spyOn(window, "open").mockImplementation(() => null);
    await expect(openWorkerStore()).rejects.toThrow("bridge unavailable");
    expect(browser).not.toHaveBeenCalled();
    await openWorkerStore();
    expect(bridge.open).toHaveBeenCalledTimes(2);
    browser.mockRestore();
  });
  it("web opens only the official Worker listing", async () => {
    bridge.platform = "web";
    const browser = vi.spyOn(window, "open").mockImplementation(() => null);
    await openWorkerStore();
    expect(browser).toHaveBeenCalledWith("https://play.google.com/store/apps/details?id=app.didisnow.worker", "_blank", "noopener,noreferrer");
    expect(bridge.open).not.toHaveBeenCalled();
    browser.mockRestore();
  });
});

describe("installable store availability", () => {
  it("requires the actual available Play build to reach the Admin minimum", async () => {
    bridge.platform = "android";
    const answer = parseUpdateAnswer({ decision: "force", min_build: 105, latest_build: 106, latest_version: "10.0.06" });
    bridge.availability.mockResolvedValueOnce({ availableBuild: 104 }).mockResolvedValueOnce({ availableBuild: 106 });
    expect(await confirmWorkerStoreAvailability(answer)).toBe(false);
    expect(await confirmWorkerStoreAvailability(answer)).toBe(true);
  });
  it("unknown old bridge without Admin published-version proof never locks a worker out", async () => {
    bridge.platform = "android"; bridge.availability.mockRejectedValue(new Error("not implemented"));
    expect(await confirmWorkerStoreAvailability(parseUpdateAnswer({ decision: "force", min_build: 105, latest_build: 106 }))).toBe(false);
  });
  it("older supported Android bridges retain Admin-confirmed mandatory compatibility", async () => {
    bridge.platform = "android"; bridge.availability.mockRejectedValue(new Error("not implemented"));
    const answer = parseUpdateAnswer({ contract_version: 1, app: "worker", platform: "android", decision: "force", min_build: 105, latest_build: 106, latest_version: "10.0.06" });
    expect(await confirmWorkerStoreAvailability(answer)).toBe(true);
    bridge.availability.mockRejectedValue(new Error("Play network unavailable"));
    expect(await confirmWorkerStoreAvailability(answer)).toBe(false);
  });
  it("configured iOS opens its Apple listing, never Google Play", async () => {
    bridge.platform = "ios";
    const popup = vi.spyOn(window, "open").mockImplementation(() => null);
    await openWorkerStore("https://apps.apple.com/app/id123456789");
    expect(popup).toHaveBeenCalledWith("https://apps.apple.com/app/id123456789", "_blank", "noopener,noreferrer");
    await expect(openWorkerStore()).rejects.toThrow("not configured");
    popup.mockRestore();
  });
  it("iOS store verification requires the installed bundle id and current store version", async () => {
    bridge.platform = "ios"; bridge.info.mockResolvedValue({ id: "app.didisnow.worker" });
    const answer = parseUpdateAnswer({ decision: "force", app: "worker", platform: "ios", min_build: 105, latest_build: 106, latest_version: "10.0.06", store_url: "https://apps.apple.com/app/id123456789" }, "ios");
    bridge.lookup.mockResolvedValueOnce({ status: 200, data: { results: [{ bundleId: "another.app", version: "10.0.06" }] } });
    expect(await confirmWorkerStoreAvailability(answer)).toBe(false);
    bridge.lookup.mockResolvedValueOnce({ status: 200, data: { results: [{ bundleId: "app.didisnow.worker", version: "10.0.06" }] } });
    expect(await confirmWorkerStoreAvailability(answer)).toBe(true);
  });
  it("store version comparison is numeric, not lexicographic", () => {
    expect(versionAtLeast("10.0.06", "9.0.99")).toBe(true);
    expect(versionAtLeast("10.0.05", "10.0.06")).toBe(false);
    expect(versionAtLeast("10.0.06", "10.0.06")).toBe(true);
    expect(versionAtLeast("unknown", "10.0.06")).toBe(false);
  });
});
