import { describe, expect, it } from "vitest";
import { isBankVerificationRequired } from "@/lib/bankWorkGate";
import { parseRegistrationResponse, REGISTRATION_ERROR_TEXT } from "@/lib/bankOnboarding";

describe("bank work gate recognition", () => {
  it("recognises the server refusal in a function reply, an error message or the HTTP body", async () => {
    expect(await isBankVerificationRequired(null, { ok: false, error: "BANK_VERIFICATION_REQUIRED: bank details must be verified" })).toBe(true);
    expect(await isBankVerificationRequired(new Error("P0001 BANK_VERIFICATION_REQUIRED: x"))).toBe(true);
    const http = { message: "non-2xx", context: new Response(JSON.stringify({ error: "update_failed", detail: "BANK_VERIFICATION_REQUIRED: x" }), { status: 400 }) };
    expect(await isBankVerificationRequired(http)).toBe(true);
  });
  it("never treats an outage or another refusal as the bank gate", async () => {
    expect(await isBankVerificationRequired(new Error("Failed to fetch"))).toBe(false);
    expect(await isBankVerificationRequired(null, { error: "update_failed" })).toBe(false);
    expect(await isBankVerificationRequired({ message: "x", context: { clone: () => ({ text: () => Promise.reject(new Error("gone")) }) } })).toBe(false);
    expect(await isBankVerificationRequired(null, null)).toBe(false);
  });
});

describe("registration sign-in-again refusal", () => {
  it("maps the server's reauthentication refusal to a verify-again message, not a generic failure", () => {
    const result = parseRegistrationResponse({ error: "reauthentication_required" });
    expect(result).toEqual({ ok: false, error: "reauthentication_required" });
    expect(REGISTRATION_ERROR_TEXT.reauthentication_required).toBe("Please verify your phone number again.");
  });
});
