import { describe, it, expect } from "vitest";
import { bankAccountState } from "@/lib/bankSelfService";

describe("direct bank payout display decisions", () => {
  it("missing bank details are Not Added even with conflicting eligibility", () => {
    expect(bankAccountState("none", true)).toBe("none");
  });
  it("Cashfree registration alone is not Ready for Payouts", () => {
    expect(bankAccountState("registered")).toBe("registering");
  });
  it("only backend-confirmed eligibility allows Ready for Payouts", () => {
    expect(bankAccountState("registered", false)).toBe("registering");
    expect(bankAccountState("registered", true)).toBe("ready");
  });
  it("rejected details require correction even with conflicting eligibility", () => {
    expect(bankAccountState("correction", true)).toBe("correction");
  });
  it("provider safety review never shows ready", () => {
    expect(bankAccountState("review", true)).toBe("correction");
  });
});