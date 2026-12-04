import { describe, expect, it } from "vitest";
import { payoutPhase } from "../payoutPhase";

const cases = [
  ["Cashfree only", true, false, "cashfree"],
  ["RazorpayX only", false, true, "razorpayx"],
  ["both methods", true, true, "cashfree"],
] as const;

describe("first 5 instant payouts apply to every worker", () => {
  for (const [name, bankReady, hasUpi, provider] of cases) {
    it(`${name} at 0 successful → instant`, () => {
      expect(payoutPhase({ mode: "instant", successful: 0, limit: 5, remaining: 5, bankReady, hasUpi })).toEqual({ phase: "instant", provider, successful: 0, limit: 5, remaining: 5 });
    });
    it(`${name} at 4 successful → instant, 1 left`, () => {
      expect(payoutPhase({ mode: "instant", successful: 4, limit: 5, remaining: 1, bankReady, hasUpi })).toMatchObject({ phase: "instant", provider, remaining: 1 });
    });
    it(`${name} at 5 successful → daily`, () => {
      expect(payoutPhase({ mode: "daily", successful: 5, limit: 5, remaining: 0, bankReady, hasUpi })).toMatchObject({ phase: "daily", provider, remaining: 0 });
    });
  }
  it("held with allowance left stays on the instant card", () => {
    expect(payoutPhase({ mode: "held", successful: 2, limit: 5, remaining: 3, bankReady: false, hasUpi: true }).phase).toBe("instant");
  });
});
