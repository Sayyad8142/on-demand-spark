import { it, expect } from "vitest";
import { batteryCanContinue } from "../setupGate";
it("safe battery continuation requires a failed/denied settings attempt, never a fake grant", () => {
  expect(batteryCanContinue("missing", false)).toBe(false);
  expect(batteryCanContinue("missing", true)).toBe(true);
  expect(batteryCanContinue("unknown", true)).toBe(true);
  expect(batteryCanContinue("granted", true)).toBe(false);
});