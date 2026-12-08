import { describe, it, expect, vi } from "vitest";
import { bankAccountState, failureReasonText, parseBankDetails, requestSharedBankVerification } from "@/lib/bankSelfService";

describe("shared family bank account (WORKER-BANK-BENEFICIARY-FIX-0812)", () => {
  it("duplicate beneficiary (review_required) shows shared verification, never ready", () => {
    const b = parseBankDetails({ status: "pending", can_edit: true, bank_setup_status: "review_required" });
    expect(b?.setup).toBe("shared");
    expect(bankAccountState("shared", true)).toBe("shared");
  });
  it("requested verification shows in progress, never ready", () => {
    expect(parseBankDetails({ status: "pending", can_edit: true, bank_setup_status: "shared_review_requested" })?.setup).toBe("shared_requested");
    expect(bankAccountState("shared_requested", true)).toBe("registering");
  });
  it("editing follows the server can_edit flag only", () => {
    expect(parseBankDetails({ status: "pending", can_edit: false, bank_setup_status: "review_required" })?.canEdit).toBe(false);
    expect(parseBankDetails({ status: "pending", can_edit: true, bank_setup_status: "review_required" })?.canEdit).toBe(true);
  });
  it("request button appears only when the server offers it", () => {
    expect(parseBankDetails({ status: "pending", can_edit: true, bank_setup_status: "review_required" })?.sharedVerificationAvailable).toBe(false);
    expect(parseBankDetails({ status: "pending", can_edit: true, bank_setup_status: "review_required", shared_verification_available: true })?.sharedVerificationAvailable).toBe(true);
  });
  it("raw provider errors are never shown to workers", () => {
    const t = failureReasonText("[permanent] Beneficiary with the given bank_account_number and bank_ifsc already exists");
    expect(t).not.toMatch(/beneficiary|bank_ifsc|exists/i);
  });
  it("sends no worker or beneficiary id and reports a missing server function as unavailable", async () => {
    const call = vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function" } });
    expect(await requestSharedBankVerification(call)).toBe("unavailable");
    expect(call).toHaveBeenCalledWith("request_shared_bank_verification", { p_consent_confirmed: true });
  });
  it("a double tap sends one request", async () => {
    const call = vi.fn().mockResolvedValue({ data: { success: true, outcome: "requested" }, error: null });
    const [a, b] = await Promise.all([requestSharedBankVerification(call), requestSharedBankVerification(call)]);
    expect([a, b]).toEqual(["requested", "requested"]);
    expect(call).toHaveBeenCalledTimes(1);
  });
});
