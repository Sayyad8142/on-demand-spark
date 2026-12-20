import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";

const read = (file: string) => fs.readFileSync(path.join(__dirname, "..", "..", file), "utf8");

describe("WORKER-IMPS-FINAL-0412 active app policy", () => {
  it("optional UPI collection does not enable a payment route", () => {
    for (const file of ["pages/Auth.tsx", "pages/AccountDetails.tsx", "pages/Earnings.tsx", "components/payouts/hybrid/PayoutProgrammeSummary.tsx", "i18n/payoutV2Messages.ts"]) {
      expect(read(file), file).not.toMatch(/save_my_payout_upi.*execution_enabled.*true|initiate.*razorpay|release.*held/i);
    }
  });
  it("has no five-payout or 7 PM wording in active payout copy", () => {
    const copy = read("i18n/payoutV2Messages.ts");
    expect(copy).not.toMatch(/5 instant|first 5|7 PM|7:00 PM|19:00/i);
    expect(copy).toContain("Included in 8 PM daily payout");
  });
  it("removed the old UPI editor and policy card implementations", () => {
    for (const file of ["components/UpiQrUpload.tsx", "components/payouts/hybrid/UpiPayoutPolicyCard.tsx", "lib/upiPayoutPolicy.ts"]) {
      expect(fs.existsSync(path.join(__dirname, "..", "..", file)), file).toBe(false);
    }
  });
  it("keeps customer UPI collection separate from worker payouts", () => {
    expect(read("components/PaymentCollectionModal.tsx")).toContain("Customer paid via UPI");
  });
});
