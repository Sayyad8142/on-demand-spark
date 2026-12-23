import { describe, expect, it } from "vitest";
import { payoutPhase } from "../payoutPhase";

describe("final Cashfree IMPS instant allowance", () => {
  for (const bankReady of [true, false]) {
    it(`bankReady=${bankReady}: 0 successful shows 0/10 instant`, () => {
      expect(payoutPhase({ mode: bankReady ? "instant" : "held", successful: 0, limit: 10, remaining: 10, bankReady, provider: "cashfree" })).toEqual({ phase: bankReady ? "instant" : "held", provider: bankReady ? "cashfree" : "none", successful: 0, limit: 10, remaining: 10 });
    });
    it(`bankReady=${bankReady}: 9 successful and 1 remaining stays instant`, () => {
      expect(payoutPhase({ mode: bankReady ? "instant" : "held", successful: 9, limit: 10, remaining: 1, bankReady })).toMatchObject({ phase: bankReady ? "instant" : "held", successful: 9, remaining: 1 });
    });
    it(`bankReady=${bankReady}: 10 successful shows daily`, () => {
      expect(payoutPhase({ mode: bankReady ? "daily" : "held", successful: 10, limit: 10, remaining: 0, bankReady })).toMatchObject({ phase: bankReady ? "daily" : "held", successful: 10, remaining: 0 });
    });
  }
  it("a reserved tenth slot is not counted as a success", () => {
    const result = payoutPhase({ mode: "daily", successful: 9, limit: 10, remaining: 0, bankReady: true });
    expect(result.successful).toBe(9);
    expect(result.remaining).toBe(0);
    expect(result.phase).toBe("daily");
  });
});
