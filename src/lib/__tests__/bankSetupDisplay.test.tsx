import { describe, it, expect } from "vitest";
import { bankAccountState, isBankCorrectionRequired, parseBankDetails } from "@/lib/bankSelfService";

describe("direct bank payout display decisions", () => {
  it("recognizes the deployed correction prefix without treating every hold as a bank failure", () => {
    expect(isBankCorrectionRequired("Correction Required: account rejected")).toBe(true);
    expect(isBankCorrectionRequired("Correct your bank details.")).toBe(true);
    expect(isBankCorrectionRequired("Waiting for earlier instant payouts")).toBe(false);
    expect(isBankCorrectionRequired(null)).toBe(false);
  });
  it("failed registration maps to correction in the revised bank contract", () => {
    expect(parseBankDetails({ status: "pending", can_edit: true, bank_setup_status: "failed" })?.setup).toBe("correction");
  });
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
    expect(bankAccountState("shared", true)).not.toBe("ready");
  });
});