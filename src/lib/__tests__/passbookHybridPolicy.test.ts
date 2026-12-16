import { describe, expect, it, vi } from "vitest";
import { aggregateSchema, authorizeFallback, DEFAULT_CONFIGURATION } from "../../../docs/passbook-hybrid-2026-12-16/server/hybridPolicy";
describe("disabled server-only vision preparation", () => {
  const context = { workerId: "synthetic-worker", consent: true, ownerApproved: true };
  it("default refuses before quota reservation or any provider execution", async () => {
    const reserve = vi.fn();
    expect(await authorizeFallback(DEFAULT_CONFIGURATION, context, { reserve })).toBe("disabled");
    expect(reserve).not.toHaveBeenCalled();
  });
  it("Admin ON alone cannot bypass separate owner approval", async () => {
    expect(await authorizeFallback({ ...DEFAULT_CONFIGURATION, enabled: true }, { ...context, ownerApproved: false }, { reserve: vi.fn() })).toBe("disabled");
  });
  it.each([null, { ...context, consent: false }, { ...context, workerId: "" }])("refuses unverified or unconsented processing", async value => {
    expect(await authorizeFallback({ ...DEFAULT_CONFIGURATION, enabled: true }, value, { reserve: vi.fn() })).not.toBe("allowed");
  });
  it("zero budget never reserves or spends", async () => {
    const reserve = vi.fn();
    expect(await authorizeFallback({ ...DEFAULT_CONFIGURATION, enabled: true }, context, { reserve })).toBe("budget_exhausted");
    expect(reserve).not.toHaveBeenCalled();
  });
  it("daily and monthly limits require a trusted atomic reservation", async () => {
    const reserve = vi.fn().mockResolvedValue(false);
    expect(await authorizeFallback({ ...DEFAULT_CONFIGURATION, enabled: true, monthlyBudgetMicroUsd: 1000 }, context, { reserve })).toBe("quota_exhausted");
    expect(reserve).toHaveBeenCalledWith(context.workerId, 5, 1000);
  });
  it("invalid or extra configuration fails closed", async () => {
    expect(await authorizeFallback({ ...DEFAULT_CONFIGURATION, enabled: true, apiKey: "not-a-real-key" }, context, { reserve: vi.fn() })).toBe("disabled");
  });
  it("statistics reject account numbers and extracted contents", () => {
    expect(aggregateSchema.safeParse({ day: "2026-12-16", provider: "local", outcome: "review", durationBucket: "under_5s", count: 1, costMicroUsd: 0, account: "00123456789" }).success).toBe(false);
  });
});