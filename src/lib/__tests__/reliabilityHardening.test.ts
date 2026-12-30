import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ read: vi.fn(), signal: undefined as AbortSignal | undefined }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  const q = { select: () => q, eq: () => q, abortSignal: (s: AbortSignal) => { h.signal = s; return q; }, maybeSingle: () => h.read() }; return q;
} } }));
vi.mock("../workerOperationalState", () => ({ isConfirmedOperationalWorkerId: () => true, readCurrentOperationalWorkerId: async () => { const answer = await h.read(); if (answer.error) throw answer.error; return answer.data?.id ?? null; } }));
import { ownWorkerId, registerOwnWorkerSource, forgetOwnWorker, peekOwnWorkerId, IDENTITY_SOURCE_WAIT_MS } from "../ownWorker";
import { boundedRead, LIVE_READ_TIMEOUT_MS } from "../requestTimeout";
import { setStartupAccount, invalidateStartupAccount, captureStartupScope } from "../startupSession";
import { clearStartupCache, writeStartupCache, readStartupCache } from "../startupCache";

beforeEach(() => { vi.useFakeTimers(); setStartupAccount(undefined); forgetOwnWorker(); h.read.mockReset(); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); setStartupAccount(undefined); });
describe("bounded identity and obsolete account responses", () => {
  it("a stalled source yields to one shared own-worker read within the bound", async () => {
    registerOwnWorkerSource("a", new Promise(() => {}));
    h.read.mockResolvedValue({ data: { id: "wa" }, error: null });
    const results = Promise.all([ownWorkerId("a"), ownWorkerId("a"), ownWorkerId("a")]);
    await vi.advanceTimersByTimeAsync(IDENTITY_SOURCE_WAIT_MS + 1);
    expect(await results).toEqual(["wa", "wa", "wa"]);
    expect(h.read).toHaveBeenCalledTimes(1);
  });
  it("an unresponsive identity read times out, aborts transport, and allows one subsequent read", async () => {
    h.read.mockReturnValue(new Promise(() => {}));
    const failed = expect(ownWorkerId("a")).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(LIVE_READ_TIMEOUT_MS + 1); await failed;
    // The bounded owner discards transport results even when the RPC ignores cancellation.
    h.read.mockResolvedValue({ data: { id: "wa" }, error: null });
    expect(await ownWorkerId("a")).toBe("wa");
    expect(h.read).toHaveBeenCalledTimes(2);
  });
  it("logout invalidates a pending source even if the same account signs in again", async () => {
    setStartupAccount("a");
    let release!: (id: string) => void;
    registerOwnWorkerSource("a", new Promise<string>(r => { release = r; }));
    const old = captureStartupScope("a");
    invalidateStartupAccount(); forgetOwnWorker(); clearStartupCache(); setStartupAccount("a");
    release("obsolete-wa"); await Promise.resolve(); await Promise.resolve();
    expect(old.current()).toBe(false);
    expect(peekOwnWorkerId("a")).toBeNull();
  });
  it("a delayed direct identity cannot prime another account or repopulate cleared memory", async () => {
    setStartupAccount("a"); let finish!: (v: unknown) => void;
    h.read.mockReturnValue(new Promise(r => { finish = r; }));
    const old = ownWorkerId("a");
    await vi.advanceTimersByTimeAsync(0);
    setStartupAccount("b"); forgetOwnWorker();
    finish({ data: { id: "wa" }, error: null });
    await expect(old).rejects.toThrow(/Obsolete/);
    expect(peekOwnWorkerId("a")).toBeNull(); expect(peekOwnWorkerId("b")).toBeNull();
    writeStartupCache("worker-profile", "a", { id: "wa" });
    expect(readStartupCache("worker-profile", "a", 60_000)).toBeUndefined();
  });
  it("bounded reads reject cancellation even when the transport ignores its signal", async () => {
    const controller = new AbortController();
    const failed = expect(boundedRead(() => new Promise(() => {}), controller.signal)).rejects.toThrow(/cancelled/);
    controller.abort(); await failed;
  });
});