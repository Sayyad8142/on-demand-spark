import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { stripWorkerReviewBootstrap, stripWorkerReviewApp, stripWorkerAdminApp, workerReviewIsolation } from "../../../scripts/worker-review-isolation";

describe("Worker production/review build isolation", () => {
  const source = readFileSync("src/main.tsx", "utf8");
  it("removes both synthetic entry imports before normal dependency discovery", () => {
    const production = stripWorkerReviewBootstrap(source);
    expect(production).not.toContain("./pages/SmartPayoutCandidate");
    expect(production).not.toContain("./pages/BankVerificationReview");
    expect(production).not.toContain("bank-signup-review");
    expect(production).toContain("await initializeStorageCache()");
    expect(production).toContain('import("./App.tsx")');
  });
  it("preserves every byte outside the review-only boundary", () => {
    const start = source.indexOf("  // WORKER_REVIEW_BOOTSTRAP_BEGIN");
    const end = source.indexOf("  // WORKER_REVIEW_BOOTSTRAP_END") + "  // WORKER_REVIEW_BOOTSTRAP_END".length;
    expect(stripWorkerReviewBootstrap(source)).toBe(source.slice(0, start) + source.slice(end));
  });
  it("fails closed if the review boundary is missing or duplicated", () => {
    expect(() => stripWorkerReviewBootstrap(source.replace("WORKER_REVIEW_BOOTSTRAP_END", "BROKEN"))).toThrow();
    expect(() => stripWorkerReviewBootstrap(source + "  // WORKER_REVIEW_BOOTSTRAP_BEGIN")).toThrow();
  });
  it.each(["bank-verification-review", "smart-payout-candidate", "development"])("retains existing review behavior in %s", mode => {
    const transform = workerReviewIsolation(mode).transform;
    if (typeof transform !== "function") throw new Error("Expected transform hook");
    expect(transform.call({} as never, source, "/dev-server/src/main.tsx")).toBeUndefined();
  });
  it("removes the second synthetic import path without changing live routes", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    const production = stripWorkerReviewApp(app);
    expect(production).not.toContain("./pages/SmartPayoutCandidate");
    const routes = (s: string) => s.match(/<Route[^\n]+/g);
    expect(routes(production)).toEqual(routes(app));
    expect(production).toContain("<AuthProvider>");
  });
  it("does not change other application modules", () => {
    const transform = workerReviewIsolation("production").transform;
    if (typeof transform !== "function") throw new Error("Expected transform hook");
    expect(transform.call({} as never, "unchanged", "/dev-server/src/pages/Home.tsx")).toBeUndefined();
  });
  it('excludes only the four Admin tools, preserving worker recovery and practice', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    const production = stripWorkerAdminApp(app);
    for (const name of ['AdminUploadQr', 'AdminTokenHealth', 'AdminPriorityShadow', 'AdminDispatchTelemetry']) expect(production).not.toContain(name);
    for (const name of ['BookingDiagnostics', 'AuthDebug', 'TestBooking', 'VerifyPush', 'DevCacheReset']) expect(production).toContain(name);
    expect(() => stripWorkerAdminApp(app.replace('WORKER_REVIEW_ADMIN_ROUTES_END', 'BROKEN'))).toThrow();
  });
  it('keeps Admin routes only in an isolated diagnostic build and excludes synthetic data', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    const transform = workerReviewIsolation('worker-diagnostics').transform;
    if (typeof transform !== 'function') throw new Error('Expected transform hook');
    const result = transform.call({} as never, app, '/dev-server/src/App.tsx') as { code: string };
    expect(result.code).toContain('<AdminDiagnosticGate><AdminUploadQr');
    expect(result.code).not.toContain('./pages/SmartPayoutCandidate');
  });
});