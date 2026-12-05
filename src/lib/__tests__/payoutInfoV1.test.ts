import { describe, it, expect } from "vitest";
import { parsePayoutInfoV1, statusFromCode, hasUpcomingDaily, bankStatusText, readMyPayoutInfoV1, reasonCodeHint } from "@/lib/payoutInfoV1";

const base = {
  contract_version: 1, generated_at: "2026-12-05T10:00:00Z", payout_mode: "daily", bank_status_code: "READY",
  upcoming_daily: { amount_inr: 450, booking_count: 3, scheduled_at: "2026-12-05T14:30:00Z", eligible: true, eligibility_code: "ELIGIBLE" },
  items: [{ payout_id: "p1", payout_type: "instant", provider: "cashfree", amount_inr: 222, raw_status: "processing", status_code: "PROCESSING", reason_code: null, reason_text: null, booking_count: 1, scheduled_at: null, reference: "CF1", created_at: "2026-12-05T09:00:00Z", paid_at: null, failed_at: null, destination: { bank_name: "Union Bank", masked_account: "••••7068", ifsc: "UBIN0824313", captured_at: "2026-12-05T09:00:00Z" }, destination_recorded: true, historical: false }],
};

describe("payout info v1", () => {
  it("parses destination and upcoming daily", () => {
    const p = parsePayoutInfoV1(base)!;
    expect(p.items[0].destination?.maskedAccount).toBe("••••7068");
    expect(hasUpcomingDaily(p.upcomingDaily)).toBe(true);
  });
  it("never uses a destination when not recorded", () => {
    const p = parsePayoutInfoV1({ ...base, items: [{ ...base.items[0], destination_recorded: false }] })!;
    expect(p.items[0].destination).toBeNull();
    expect(p.items[0].destinationRecorded).toBe(false);
  });
  it("nothing due is not an upcoming payout", () => {
    expect(hasUpcomingDaily({ amountInr: 0, bookingCount: 0, scheduledAt: null, eligible: false, eligibilityCode: "NOTHING_DUE" })).toBe(false);
  });
  it("maps codes; unknown and paid-without-date are under review", () => {
    expect(statusFromCode("WAITING_PREVIOUS_TRANSFER", null)).toBe("waiting_previous");
    expect(statusFromCode("SOMETHING_NEW", null)).toBe("under_review");
    expect(statusFromCode("PAID", null)).toBe("under_review");
    expect(statusFromCode("PAID", "2026-12-05T10:00:00Z")).toBe("paid");
    expect(bankStatusText("READY")).toBeNull();
    expect(bankStatusText("WHATEVER")).toBe("Under review");
  });
  it("historical pre-cutoff payouts are explained as not new earnings", () => {
    expect(reasonCodeHint("UNDER_REVIEW", "HISTORICAL_PRE_CUTOFF")).toMatch(/not new earnings/);
  });
  it("rejects malformed or other versions, and throws when the RPC errors", async () => {
    expect(parsePayoutInfoV1({ ...base, contract_version: 2 })).toBeNull();
    expect(parsePayoutInfoV1({ ...base, items: "x" })).toBeNull();
    await expect(readMyPayoutInfoV1(async () => ({ data: null, error: { message: "not found" } }))).rejects.toThrow();
  });
});
