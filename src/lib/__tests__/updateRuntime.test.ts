import { afterEach, describe, expect, it, vi } from "vitest";
import { beginCriticalOperation, criticalOperationActive, duringCriticalOperation, holdConfirmedAcceptance, resolveConfirmedAcceptance } from "../criticalOperations";
import { createUpdateChecker, freshUpdateSnapshot, mandatoryAcceptanceBlocked, readPublicUpdateDecision, setUpdateSnapshot, UPDATE_DECISION_MAX_AGE_MS, UPDATE_REQUEST_TIMEOUT_MS } from "../updateRuntime";
import { parseUpdateAnswer, toBuild } from "../updateDecision";
import { configVersion, parseNativeAppInfo, type InstalledVersion } from "../installedVersion";

vi.mock("@/config/env", () => ({ getSupabaseUrl: () => "https://project.supabase.co", getSupabaseAnonKey: () => "public-test-key" }));
const native = (build = 104): InstalledVersion => ({ version: "10.0.04", build, source: "native", platform: "android" });
const answer = (extra: Record<string, unknown> = {}) => ({ contract_version: 1, app: "worker", platform: "android", decision: "force", installed_build: 104, min_build: 105, latest_build: 106, latest_version: "10.0.06", updated_at: "2026-12-02T20:00:00Z", ...extra });
const idle = { bookingLoaded: true, activeBookingStatus: null, pathname: "/home" };
afterEach(() => { setUpdateSnapshot(null); resolveConfirmedAcceptance("won"); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("mandatory decision freshness and acceptance safety", () => {
  it("refuses NEW acceptance after work ends even if another offer is showing", () => {
    setUpdateSnapshot({ answer: parseUpdateAnswer(answer()), build: 104, checkedAt: 1000, storeAvailable: true });
    expect(mandatoryAcceptanceBlocked({ ...idle, activeBookingStatus: "started" }, 1001)).toBe(false);
    expect(mandatoryAcceptanceBlocked({ ...idle, activeBookingStatus: "completed", offerVisible: true }, 1001)).toBe(true);
  });
  it.each(["/start-booking/abc", "/complete-booking/abc", "/otp-verify"])("never interrupts critical route %s", pathname => {
    setUpdateSnapshot({ answer: parseUpdateAnswer(answer()), build: 104, checkedAt: 1000, storeAvailable: true });
    expect(mandatoryAcceptanceBlocked({ ...idle, pathname }, 1001)).toBe(false);
  });
  it("never blocks an unknown booking state or unknown store availability", () => {
    setUpdateSnapshot({ answer: parseUpdateAnswer(answer()), build: 104, checkedAt: 1000, storeAvailable: true });
    expect(mandatoryAcceptanceBlocked({ ...idle, bookingLoaded: false }, 1001)).toBe(false);
    setUpdateSnapshot({ answer: parseUpdateAnswer(answer()), build: 104, checkedAt: 1000, storeAvailable: false });
    expect(mandatoryAcceptanceBlocked(idle, 1001)).toBe(false);
  });
  it("expires cached mandatory decisions and rejects a backwards clock", () => {
    const snapshot = { answer: parseUpdateAnswer(answer()), build: 104, checkedAt: 1000, storeAvailable: true };
    setUpdateSnapshot(snapshot);
    expect(freshUpdateSnapshot(snapshot, 999)).toBeNull();
    expect(mandatoryAcceptanceBlocked(idle, 1000 + UPDATE_DECISION_MAX_AGE_MS)).toBe(false);
  });
  it("required and newer builds are never blocked", () => {
    for (const build of [105, 106, 107]) {
      setUpdateSnapshot({ answer: parseUpdateAnswer(answer()), build, checkedAt: 1000, storeAvailable: true });
      expect(mandatoryAcceptanceBlocked(idle, 1001)).toBe(false);
    }
  });
  it("OFF immediately removes acceptance blocking", () => {
    setUpdateSnapshot({ answer: parseUpdateAnswer(answer({ decision: "none" })), build: 104, checkedAt: 1000, storeAvailable: true });
    expect(mandatoryAcceptanceBlocked(idle, 1001)).toBe(false);
  });
  it("payment and OCR critical operations defer enforcement until all finish", async () => {
    const first = beginCriticalOperation(), second = beginCriticalOperation();
    setUpdateSnapshot({ answer: parseUpdateAnswer(answer()), build: 104, checkedAt: 1000, storeAvailable: true });
    expect(mandatoryAcceptanceBlocked(idle, 1001)).toBe(false);
    first(); expect(criticalOperationActive()).toBe(true);
    second(); expect(mandatoryAcceptanceBlocked(idle, 1001)).toBe(true);
    await expect(duringCriticalOperation(async () => { throw new Error("failed save"); })).rejects.toThrow("failed save");
    expect(criticalOperationActive()).toBe(false);
  });
  it("a confirmed acceptance stays protected until its server booking is read", () => {
    holdConfirmedAcceptance("won");
    expect(criticalOperationActive()).toBe(true);
    resolveConfirmedAcceptance("other"); expect(criticalOperationActive()).toBe(true);
    resolveConfirmedAcceptance("won"); expect(criticalOperationActive()).toBe(false);
  });
});

describe("fresh public update checks", () => {
  it("sends actual installed 10.0.07 and build 107 to Admin without changing RPC arguments", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(answer({ installed_build: 107, decision: "none" })), { status: 200 }));
    const checker = createUpdateChecker({
      installed: async () => ({ version: "10.0.07", build: 107, source: "native", platform: "android" }),
      read: readPublicUpdateDecision, available: async () => true,
    });
    await checker.check();
    expect(fetcher).toHaveBeenCalledWith("https://project.supabase.co/rest/v1/rpc/get_app_update_decision", expect.objectContaining({
      body: JSON.stringify({ _app: "worker", _platform: "android", _build: 107 }),
      headers: expect.objectContaining({ "x-client-info": "didi-now-worker/10.0.07 (android; build=107)" }),
    }));
  });
  it("uses the existing anonymous RPC, independently of any signed-in session", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(answer()), { status: 200 }));
    await readPublicUpdateDecision("android", 104);
    expect(fetcher).toHaveBeenCalledWith("https://project.supabase.co/rest/v1/rpc/get_app_update_decision", expect.objectContaining({ cache: "no-store", body: JSON.stringify({ _app: "worker", _platform: "android", _build: 104 }), headers: { apikey: "public-test-key", "Content-Type": "application/json", "x-client-info": "didi-now-worker/unknown (android; build=104)" } }));
  });
  it("does not report a guessed source build on a phone", async () => {
    const read = vi.fn();
    const checker = createUpdateChecker({ installed: async () => configVersion("android"), read, available: async () => true });
    expect(await checker.check()).toBeNull(); expect(read).not.toHaveBeenCalled();
    expect(configVersion("android").build).toBeNull();
  });
  it("late force responses cannot overwrite a newer Admin OFF response", async () => {
    let finish: (value: unknown) => void = () => {};
    const read = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(answer({ decision: "none", updated_at: "2026-12-02T21:00:00Z" }));
    const checker = createUpdateChecker({ installed: async () => native(), read, available: async () => true });
    const first = checker.check(); await vi.waitFor(() => expect(read).toHaveBeenCalledOnce());
    expect((await checker.check())?.answer.decision).toBe("none");
    finish(answer()); expect(await first).toBeUndefined();
  });
  it("older policy timestamps do not re-enable a mandatory lock", async () => {
    const read = vi.fn().mockResolvedValueOnce(answer({ decision: "none", updated_at: "2026-12-02T21:00:00Z" })).mockResolvedValueOnce(answer());
    const checker = createUpdateChecker({ installed: async () => native(), read, available: async () => true });
    await checker.check(); expect(await checker.check()).toBeNull();
  });
  it("network errors clear rather than retain an indefinite mandatory answer", async () => {
    const read = vi.fn().mockResolvedValueOnce(answer()).mockRejectedValueOnce(new Error("offline"));
    const checker = createUpdateChecker({ installed: async () => native(), read, available: async () => true });
    expect((await checker.check())?.answer.decision).toBe("force");
    expect(await checker.check()).toBeNull();
  });
  it("unavailable store builds cannot create an enforceable mandatory decision", async () => {
    const checker = createUpdateChecker({ installed: async () => native(), read: async () => answer(), available: async () => false });
    expect((await checker.check())?.storeAvailable).toBe(false);
  });
  it("a hung native build lookup has a bounded timeout", async () => {
    vi.useFakeTimers();
    const checker = createUpdateChecker({ installed: () => new Promise(() => {}), read: vi.fn(), available: async () => true });
    const request = checker.check();
    await vi.advanceTimersByTimeAsync(UPDATE_REQUEST_TIMEOUT_MS);
    expect(await request).toBeNull();
  });
  it("unknown targets, mismatched echoed builds and impossible minima are ignored", () => {
    for (const extra of [{ app: "customer" }, { platform: "ios" }, { installed_build: 103 }, { min_build: 107, latest_build: 106 }, { contract_version: 99 }]) {
      expect(parseUpdateAnswer(answer(extra), "android", 104).decision).toBe("none");
    }
  });
  it("supports only configured iOS official listings", () => {
    expect(parseUpdateAnswer(answer({ platform: "ios", store_url: "https://apps.apple.com/app/id123456789" }), "ios", 104).decision).toBe("force");
    expect(parseUpdateAnswer(answer({ platform: "ios", store_url: "https://play.google.com/store/apps/details?id=app.didisnow.worker" }), "ios", 104).decision).toBe("none");
  });
  it("native and server build parsing reject version names, fractions and overflow", () => {
    for (const build of ["10.0.06", "1e2", 104.5, 2100000001]) {
      expect(toBuild(build)).toBeNull(); expect(parseNativeAppInfo({ version: "10.0.06", build }, "android")).toBeNull();
    }
    expect(parseNativeAppInfo({ version: "10.0.06", build: "106" }, "ios")?.build).toBe(106);
  });
});