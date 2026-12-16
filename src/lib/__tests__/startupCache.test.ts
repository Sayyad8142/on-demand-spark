import { beforeEach, describe, expect, it } from "vitest";
import { clearStartupCache, readStartupCache, writeStartupCache } from "../startupCache";
import { clearAccountBrowserData } from "../accountDataCleanup";
import { timeoutSignal } from "../requestTimeout";

const DAY = 24 * 60 * 60 * 1000;

describe("start-up display cache", () => {
  beforeEach(() => localStorage.clear());

  it("returns a value only to the account that saved it", () => {
    writeStartupCache("worker-id", "user-a", "worker-a");
    expect(readStartupCache("worker-id", "user-a", DAY)).toBe("worker-a");
    expect(readStartupCache("worker-id", "user-b", DAY)).toBeUndefined();
    expect(readStartupCache("worker-id", undefined, DAY)).toBeUndefined();
  });

  it("ignores expired, future-dated and corrupt entries", () => {
    writeStartupCache("worker-id", "user-a", "worker-a", 1_000);
    expect(readStartupCache("worker-id", "user-a", DAY, 1_000 + DAY + 1)).toBeUndefined();
    expect(readStartupCache("worker-id", "user-a", DAY, 500)).toBeUndefined();
    localStorage.setItem("startup_cache_v1:worker-id:user-a", "{broken");
    expect(readStartupCache("worker-id", "user-a", DAY)).toBeUndefined();
  });

  it("a missing value removes the saved copy", () => {
    writeStartupCache("worker-profile", "user-a", { id: "w" });
    writeStartupCache("worker-profile", "user-a", null);
    expect(readStartupCache("worker-profile", "user-a", DAY)).toBeUndefined();
  });

  it("logout clears every account's cached data and keeps language", () => {
    localStorage.setItem("worker_language", "te");
    writeStartupCache("worker-id", "user-a", "worker-a");
    writeStartupCache("worker-profile", "user-b", { id: "w" });
    clearAccountBrowserData();
    expect(readStartupCache("worker-id", "user-a", DAY)).toBeUndefined();
    expect(readStartupCache("worker-profile", "user-b", DAY)).toBeUndefined();
    expect(localStorage.getItem("worker_language")).toBe("te");
    writeStartupCache("worker-id", "user-a", "worker-a");
    clearStartupCache();
    expect(localStorage.length).toBe(1);
  });
});

describe("live read time limit", () => {
  it("aborts after the limit and reports a timeout", async () => {
    const t = timeoutSignal(undefined, 10);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(t.signal.aborted).toBe(true);
    expect(t.timedOut()).toBe(true);
  });
  it("follows the caller's cancellation without calling it a timeout", () => {
    const parent = new AbortController();
    const t = timeoutSignal(parent.signal, 10_000);
    parent.abort();
    expect(t.signal.aborted).toBe(true);
    expect(t.timedOut()).toBe(false);
    t.done();
  });
  it("does not abort once the request has settled", async () => {
    const t = timeoutSignal(undefined, 10);
    t.done();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(t.signal.aborted).toBe(false);
  });
});
