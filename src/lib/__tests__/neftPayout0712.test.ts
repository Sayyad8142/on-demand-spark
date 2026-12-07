import { describe, it, expect } from "vitest";
import { parsePayoutV2Status } from "@/lib/payoutV2Status";
import { parsePayoutInfoV1, statusFromCode, codedPayoutDisplay, findPayoutForBooking } from "@/lib/payoutInfoV1";
import { transferMethodLabel } from "@/lib/payoutTransferMethod";
import { workerPayoutStatus } from "@/lib/payoutStatusExplain";
import { contractStatusState, payoutHistoryLabel, markConfirmedPayout } from "@/lib/hybridPayoutApi";
import { payoutPhase } from "@/lib/payoutPhase";

const v2 = (extra: Record<string, unknown> = {}) => ({ policy: "cashfree_imps_fresh", instant_rail: "cashfree_neft", payout_mode: "instant", successful_instant_count: 0, instant_bookings_used: 0, instant_limit: 10, reserved_count: 0, remaining_allowance: 10, available_instant_slots: 10, next_scheduled_payout_at: "2026-12-07T14:30:00Z", next_expected_payout: "After eligible booking completion", hold_reason: null, masked_bank_account: "••••1234", bank_eligible: true, cashfree_execution_enabled: true, totals_inr: { paid: 0, processing: 0, held: 0, pending: 0, failed: 0, unpaid: 0 }, ...extra });
const item = (extra: Record<string, unknown> = {}) => ({ payout_id: "p1", payout_type: "instant", provider: "cashfree", amount_inr: 300, raw_status: "processing", status_code: "PROCESSING", created_at: "2026-12-07T10:00:00Z", booking_ids: ["b1"], booking_ids_recorded: true, ...extra });
const info = (items: unknown[]) => parsePayoutInfoV1({ contract_version: 1, payout_mode: "instant", bank_status_code: "READY", items });

describe("NEFT payout compatibility", () => {
  it("new worker 0/10: NEFT rail accepted and shown from the server", () => {
    const s = parsePayoutV2Status(v2())!;
    expect(s).toMatchObject({ transferMethod: "NEFT", successfulInstantCount: 0, remainingAllowance: 10, payoutMode: "instant" });
    expect(payoutPhase({ mode: s.payoutMode, successful: 0, limit: 10, remaining: 10, bankReady: true }).phase).toBe("instant");
  });
  it("9/10 stays instant; 10/10 goes to the server's daily mode", () => {
    expect(payoutPhase({ mode: "instant", successful: 9, limit: 10, remaining: 1, bankReady: true }).phase).toBe("instant");
    const done = parsePayoutV2Status(v2({ successful_instant_count: 10, instant_bookings_used: 10, remaining_allowance: 0, available_instant_slots: 0, payout_mode: "daily" }))!;
    expect(payoutPhase({ mode: done.payoutMode, successful: 10, limit: 10, remaining: 0, bankReady: true }).phase).toBe("daily");
  });
  it("older IMPS reply still parses and shows IMPS, never NEFT", () => {
    expect(parsePayoutV2Status(v2({ instant_rail: "cashfree_imps" }))?.transferMethod).toBe("IMPS");
    expect(parsePayoutV2Status(v2({ instant_rail: "cashfree_imps", transfer_method: "NEFT" }))?.transferMethod).toBe("NEFT");
    expect(parsePayoutV2Status(v2({ instant_rail: "razorpayx_upi" }))).toBeNull();
  });
  it("unknown method shows nothing instead of a guess", () => {
    expect(transferMethodLabel("swift")).toBeNull();
    expect(info([item()])!.items[0].transferMethod).toBeNull();
  });
  it("NEFT processing is not Paid; success needs paid_at", () => {
    expect(codedPayoutDisplay({ statusCode: "PROCESSING", reasonCode: null, paidAt: null }).status).toBe("processing");
    expect(statusFromCode("PAID", null)).toBe("under_review");
    expect(contractStatusState("paid", null)).toBe("processing");
    const ok = info([item({ raw_status: "paid", status_code: "PAID", paid_at: "2026-12-07T11:00:00Z", transfer_method: "neft", reference: "UTR123" })])!.items[0];
    expect(ok).toMatchObject({ transferMethod: "NEFT", reference: "UTR123" });
    expect(codedPayoutDisplay(ok).status).toBe("paid");
  });
  it("failed then retried: retry is not Failed, then Paid after confirmation", () => {
    expect(statusFromCode("RETRY_SCHEDULED", null)).toBe("retry_scheduled");
    expect(statusFromCode("RETRYING", null)).toBe("retrying");
    expect(workerPayoutStatus("retry_scheduled", null)).toBe("retry_scheduled");
    expect(payoutHistoryLabel("retry_scheduled", null)).toBe("Retry scheduled");
    expect(contractStatusState("retrying", null)).toBe("processing");
    const seen = new Set<string>();
    expect(markConfirmedPayout(seen, "p1", "retrying", null)).toBe(false);
    expect(markConfirmedPayout(seen, "p1", "paid", "2026-12-07T12:00:00Z")).toBe(true);
    expect(markConfirmedPayout(seen, "p1", "paid", "2026-12-07T12:00:00Z")).toBe(false);
  });
  it("consolidated daily payout: every included booking maps to the same payout by id", () => {
    const items = info([item({ payout_id: "d1", payout_type: "daily_batch", status_code: "SCHEDULED_DAILY", booking_ids: ["b1", "b2", "b3"] })])!.items;
    for (const b of ["b1", "b2", "b3"]) expect(findPayoutForBooking(items, b)?.payoutId).toBe("d1");
    expect(findPayoutForBooking(items, "b9")).toBeUndefined();
  });
  it("bank registration issue, on hold, admin action and cash map to their own statuses", () => {
    expect(statusFromCode("BANK_REGISTRATION_REQUIRED", null)).toBe("registration_pending");
    expect(statusFromCode("ON_HOLD", null)).toBe("on_hold");
    expect(statusFromCode("ADMIN_ACTION_REQUIRED", null)).toBe("admin_action");
    expect(statusFromCode("PAID_IN_CASH", "2026-11-01T00:00:00Z")).toBe("paid_cash");
    expect(statusFromCode("PAID_IN_CASH", null)).toBe("under_review");
    expect(statusFromCode("SOMETHING_NEW", null)).toBe("under_review");
  });
  it("historical IMPS payout keeps IMPS", () => {
    const h = info([item({ raw_status: "paid", status_code: "PAID", paid_at: "2026-10-01T00:00:00Z", payout_method: "imps", historical: true })])!.items[0];
    expect(h).toMatchObject({ transferMethod: "IMPS", historical: true });
  });
});

describe("live NEFT contract (Admin c5d4d827)", () => {
  it("live status: cashfree_neft + NEFT, internal policy id ignored for method", () => {
    const s = parsePayoutV2Status(v2({ policy: "cashfree_imps_fresh", policy_display: "cashfree_fresh", instant_rail: "cashfree_neft", transfer_method: "NEFT", next_expected_payout: "Next daily 8 PM IST bank payout (NEFT)" }))!;
    expect(s.transferMethod).toBe("NEFT");
  });
  it("items without a per-payout method show none, even when the current setting is NEFT", () => {
    const parsed = parsePayoutInfoV1({ contract_version: 1, contract_revision: 3, transfer_method: "NEFT", instant_rail: "cashfree_neft", payout_mode: "daily", bank_status_code: "READY", items: [item()] })!;
    expect(parsed.items[0].transferMethod).toBeNull();
  });
  it("actual method beats requested; requested alone is labelled requested", () => {
    const [a, r] = info([item({ actual_transfer_method: "IMPS", requested_transfer_method: "NEFT" }), item({ payout_id: "p2", requested_transfer_method: "NEFT" })])!.items;
    expect(a).toMatchObject({ transferMethod: "IMPS", transferMethodRequested: false });
    expect(r).toMatchObject({ transferMethod: "NEFT", transferMethodRequested: true });
  });
});
