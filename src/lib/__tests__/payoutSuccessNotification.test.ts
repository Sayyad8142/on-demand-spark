import { describe, expect, it } from "vitest";
import { bankRegisteredText, isBankRegistered, isPayoutSuccess, parsePayoutSuccess, payoutSuccessText, payoutTapPath, takePendingPayoutNavigation } from "../payoutSuccessNotification";

const id = "3f2a1c4e-1b2d-4c3e-9a8b-7c6d5e4f3a2b";
const msg = (extra: Record<string, unknown> = {}) => ({ type: "PAYOUT_SUCCESS", payout_id: id, amount_inr: "200", payout_type: "instant", currency: "INR", ...extra });

describe("PAYOUT_SUCCESS notification", () => {
  it("instant uses the payload amount", () => {
    expect(payoutSuccessText(parsePayoutSuccess(msg())!, "en").body).toBe("₹200 received successfully in your bank account.");
    expect(payoutSuccessText(parsePayoutSuccess(msg({ amount_inr: "350" }))!, "en").body).toBe("₹350 received successfully in your bank account.");
  });
  it("daily batch uses Indian grouping", () => {
    expect(payoutSuccessText(parsePayoutSuccess(msg({ amount_inr: "1010", payout_type: "daily_batch" }))!, "en").body).toBe("Your daily earnings of ₹1,010 have been paid successfully.");
    expect(parsePayoutSuccess(msg({ amount_inr: "1234567.5" }))!.amount).toBe("12,34,567.50");
  });
  it("has Hindi and Telugu text with the amount", () => {
    const p = parsePayoutSuccess(msg({ amount_inr: "1010", payout_type: "daily_batch" }))!;
    expect(payoutSuccessText(p, "hi").body).toContain("₹1,010");
    expect(payoutSuccessText(p, "te").body).toContain("₹1,010");
    expect(payoutSuccessText(p, "hi").title).not.toBe(payoutSuccessText(p, "en").title);
  });
  it.each([undefined, "INR", "inr"])("accepts deployed daily type with currency %s", currency => {
    expect(parsePayoutSuccess(msg({ payout_type: "daily", amount_inr: "1010", currency }))).toEqual({ payoutId: id, amount: "1,010", daily: true });
  });
  it("drops malformed payloads", () => {
    for (const bad of [{ payout_id: "x" }, { amount_inr: "0" }, { amount_inr: "-5" }, { amount_inr: "abc" }, { payout_type: "manual" }, { currency: "USD" }, { type: "BOOKING_ALERT" }])
      expect(parsePayoutSuccess(msg(bad))).toBeNull();
  });
  it("taps open that payout, or payout history for an invalid id", () => {
    expect(payoutTapPath(id)).toBe(`/earnings/payouts?payout=${id}`);
    expect(payoutTapPath("'><script>")).toBe("/earnings/payouts");
  });
  it("accepts the current notification_type alias", () => {
    expect(isPayoutSuccess({ notification_type: "PAYOUT_SUCCESS" })).toBe(true);
  });
  it("consumes cold-start payout navigation once and drops untrusted destinations", () => {
    window.__pendingPayoutNavigation = { screen: "payouts", payoutId: id };
    expect(takePendingPayoutNavigation()).toEqual({ screen: "payouts", payoutId: id });
    expect(takePendingPayoutNavigation()).toBeNull();
    for (const pending of [{ screen: "https://evil.example", payoutId: id }, { screen: "payouts", payoutId: "bad" }]) {
      window.__pendingPayoutNavigation = pending;
      expect(takePendingPayoutNavigation()).toBeNull();
    }
  });
});

describe("BANK_REGISTERED notification", () => {
  it("recognises the deployed data type and notification_type", () => {
    expect(isBankRegistered({ type: "BANK_REGISTERED", notification_type: "BANK_REGISTERED" })).toBe(true);
    expect(isBankRegistered({ type: "BOOKING_ALERT" })).toBe(false);
  });
  it("has distinct English, Hindi and Telugu registration text without claiming verification or payment", () => {
    const en = bankRegisteredText("en"), hi = bankRegisteredText("hi"), te = bankRegisteredText("te");
    expect(new Set([en.title, hi.title, te.title]).size).toBe(3);
    for (const text of [en, hi, te]) {
      expect(text.body).toContain("Cashfree");
      expect(text.body).not.toMatch(/verified|सत्यापित|ధృవీకరించబడింది/i);
      expect(text.body).not.toMatch(/paid|भुगतान हो गया|చెల్లించబడింది/i);
    }
  });
});
