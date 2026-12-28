import { describe, expect, it, vi } from "vitest";
import { registerWorkerV2, validateOptionalSignupBank } from "../bankOnboarding";
import { contractStatusState, createHybridPayoutClient, historyToConsolidated, markConfirmedPayout, parseHistory, parseSummary, payoutHistoryLabel, summaryToDailyView, summaryToInstantView } from "../hybridPayoutApi";
import { formatIstDateTime, parsePayoutV2Status } from "../payoutV2Status";
import { canSubmitBank, parseBankDetails } from "../bankSelfService";
import { readinessAllowsBookings } from "../payoutBookingGate";
import { scanToForm } from "../passbookText";
import { formatSettlementTime } from "@/components/payouts/hybrid/HybridPayoutCards";
import { instantSlotsExhausted } from "../hybridPayout";

const bank = { holder: "Test Worker", account: "001234567890", confirmation: "001234567890", ifsc: "HDFC0001234", bankName: "HDFC Bank" };
const blank = { holder: "", account: "", confirmation: "", ifsc: "", bankName: "" };
const base = { fullName: "Test Worker", phone: "9876543210", services: ["maid"], community: "test" };
const success = { data: { ok: true, worker_id: "test-worker", bank_details_provided: true }, error: null };
const rawSummary = (count: number, extra: Record<string, unknown> = {}) => ({
  payout_mode: count === 10 ? "daily" : "instant", successful_count: count, remaining_count: 10 - count, reserved_count: 0,
  instant_slots: { limit: 10, allocated: count, settled: count, remaining: 10 - count },
  today: { date_ist: "2026-12-02", earned_inr: 1010, bookings: 6 },
  totals_inr: { awaiting_payout: 400, prepared: 0, processing: 200, paid: 500, failed: 0, held: 410 }, pending_earnings_inr: 1010,
  next_settlement: { batch_date_ist: "2026-12-02", cutoff_at: "2026-12-02T14:30:00Z", time_ist: "20:00:00", estimated_amount_inr: 400, estimated: true },
  bank_payouts_active: false, generated_at: "2026-12-02T09:00:00Z", ...extra,
});
const v2Raw = (extra: Record<string, unknown> = {}) => ({ policy: "cashfree_imps_fresh", instant_rail: "cashfree_imps", payout_mode: "instant", successful_instant_count: 3, instant_bookings_used: 3, instant_limit: 10, reserved_count: 0, remaining_allowance: 7, available_instant_slots: 7, next_scheduled_payout_at: "2026-12-02T14:30:00Z", next_expected_payout: "After eligible booking completion", hold_reason: null, masked_bank_account: "••••1234", bank_eligible: true, cashfree_execution_enabled: false, totals_inr: { paid: 0, processing: 0, held: 0, pending: 0, failed: 0, unpaid: 0 }, ...extra });

describe("new-worker bank setup", () => {
  it("rejects bankless signup without calling any financial RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ ...success, data: { ...success.data, bank_details_provided: false } });
    expect(validateOptionalSignupBank(blank)).toBeNull();
    expect(await registerWorkerV2({ ...base, bank: null }, rpc)).toEqual({ ok: false, error: "bank_details_missing" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("keeps a bank account's leading zero and sends no payout-provider identifier", async () => {
    const rpc = vi.fn().mockResolvedValue(success);
    expect(await registerWorkerV2({ ...base, bank }, rpc)).toMatchObject({ ok: true, bankDetailsProvided: true });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("register_worker_v2", expect.objectContaining({ p_upi_id: null, p_account_number: "001234567890" }));
    expect(scanToForm({ holder: null, account: bank.account, ifsc: null, bankName: null, confidence: { account: "high" } })).toMatchObject({ account: bank.account, confirmation: bank.account });
  });
  it("refuses a partially filled or mismatched bank before making an RPC", async () => {
    const rpc = vi.fn();
    expect(validateOptionalSignupBank({ ...bank, confirmation: "999999999999" })).toBe("Account numbers do not match");
    expect(await registerWorkerV2({ ...base, bank: { ...blank, holder: "Test Worker" } }, rpc)).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("V2 status parsing", () => {
  it("displays the server's zero fresh slots even if legacy payout counts are nonzero", () => {
    const raw = v2Raw({ policy: "cashfree_imps_fresh", instant_bookings_used: 0,
      successful_instant_count: 0, remaining_allowance: 10 });
    expect(parsePayoutV2Status(raw)).toMatchObject({ instantBookingsUsed: 0, remainingAllowance: 10 });
    expect(parsePayoutV2Status({ ...raw, policy: "cashfree_imps_existing", instant_bookings_used: 7 })
      ?.instantBookingsUsed).toBeUndefined();
  });
  it("keeps successful and reserved Cashfree counters separate", () => {
    expect(parsePayoutV2Status(v2Raw({ successful_instant_count: 9, instant_bookings_used: 10, reserved_count: 1, remaining_allowance: 0, available_instant_slots: 0, payout_mode: "daily" }))).toMatchObject({ successfulInstantCount: 9, reservedCount: 1, remainingAllowance: 0, availableInstantSlots: 0, instantRail: "cashfree_imps" });
  });
  it("rejects a legacy non-IMPS policy response", () => {
    expect(parsePayoutV2Status(v2Raw({ instant_rail: "razorpayx_upi" }))).toBeNull();
  });
  it("accepts revised status aliases while preserving backend mode and counters", () => {
    const raw = v2Raw({ totals_inr: undefined, next_scheduled_payout_at: undefined, hold_reason: undefined, totals: { paid: 200, processing: 0, held: 1010, pending: 1010, failed: 0, unpaid: 1010 }, next_daily_payout_at: "2026-12-03T13:30:00Z", reason: "Correction Required: Invalid account", bank_eligible: false });
    expect(parsePayoutV2Status(raw)).toMatchObject({ bankEligible: false, bankVerified: false, successfulInstantCount: 3, instantLimit: 10, totals: { paid: 200, held: 1010 }, holdReason: "Correction Required: Invalid account", nextScheduledPayoutAt: "2026-12-03T13:30:00Z" });
  });
  it("reads the held mode and server hold reason as-is", () => {
    expect(parsePayoutV2Status(v2Raw({ payout_mode: "held", hold_reason: "Bank verification is pending." }))).toMatchObject({ payoutMode: "held", holdReason: "Bank verification is pending." });
  });
  it("rejects unknown modes and malformed totals", () => {
    expect(parsePayoutV2Status(v2Raw({ payout_mode: "paid" }))).toBeNull();
    expect(parsePayoutV2Status(v2Raw({ totals_inr: { paid: "1" } }))).toBeNull();
  });
  it("shows the 8 PM cycle in IST regardless of device timezone", () => {
    expect(formatIstDateTime("2026-12-02T14:30:00Z")).toMatch(/8:00\s?pm/i);
  });
});

describe("server-controlled payout progress and schedule", () => {
  it.each(Array.from({ length: 11 }, (_, count) => count))("uses %i successful payouts without counting today's six bookings", count => {
    const summary = parseSummary(rawSummary(count));
    expect(summaryToInstantView(summary).slotsSettled).toBe(count);
    expect(summaryToInstantView(summary).slotsRemaining).toBe(10 - count);
    expect(summary.payoutMode).toBe(count === 10 ? "daily" : "instant");
    expect(instantSlotsExhausted(summaryToInstantView(summary))).toBe(count === 10);
  });
  it("reserves but does not count the final slot as successful", () => {
    const s = parseSummary(rawSummary(9, { reserved_count: 1, remaining_count: 0, payout_mode: "daily", instant_slots: { limit: 10, allocated: 10, settled: 9, remaining: 0 } }));
    expect(summaryToInstantView(s)).toMatchObject({ slotsSettled: 9, slotsRemaining: 0, slotsReserved: 1 });
    expect(s.payoutMode).toBe("daily");
  });
  it("displays the backend's 8 PM processing schedule", () => {
    const view = summaryToDailyView(parseSummary(rawSummary(10)));
    expect(view.nextPayoutAt).toBe("2026-12-02T14:30:00Z");
    expect(formatSettlementTime(view.settlementTimeIst)).toBe("8:00 PM");
    expect(view.settlementEstimated).toBe(true);
  });
  it("uses the next day's server cycle after cutoff, not the phone date", () => {
    const summary = parseSummary(rawSummary(10, { next_settlement: { batch_date_ist: "2026-12-03", cutoff_at: "2026-12-03T14:30:00Z", time_ist: "20:00:00", estimated_amount_inr: 1010 } }));
    expect(summaryToDailyView(summary).nextPayoutAt).toBe("2026-12-03T14:30:00Z");
  });
  it("never supplies a default for missing or invalid server time", () => { expect(formatSettlementTime(null)).toBeNull(); expect(formatSettlementTime("20:99")).toBeNull(); });
  it("retains held and pending balances separately from paid", () => { expect(parseSummary(rawSummary(3))).toMatchObject({ pendingEarningsInr: 1010, totalsInr: { held: 410, paid: 500 } }); });
  it("leaves existing workers eligible to work without payout details", () => { expect(readinessAllowsBookings({ workerId: "w", ready: false, enforced: true, hasBankDetails: false, beneficiaryRegistered: false, adminApproved: true, missing: ["bank_details"], verificationStatus: null, accountLast4: null, bankName: null })).toBe(true); });
  it("does not manufacture a zero balance on a backend error", async () => {
    const client = createHybridPayoutClient(vi.fn().mockResolvedValue({ data: null, error: { message: "offline" } }), true);
    await expect(client.getSummary()).rejects.toMatchObject({ code: "network" });
  });
});

describe("payment states and history", () => {
  it("permits bank corrections only when the server allows them", () => {
    const parsed = parseBankDetails({ status: "verification_failed", bank_setup_status: "needs_correction", can_edit: true, bank_submission_contract:"worker-bank-submission-v1",beneficiary_creation_on_save:false,ownership_verification_on_save:false,failure_reason: "incomplete_or_invalid_details" });
    expect(parsed?.setup).toBe("correction"); expect(canSubmitBank(parsed)).toBe(true);
  });
  it("uses server can_edit rather than a client verification lock", () => {
    expect(canSubmitBank(parseBankDetails({ status: "pending", bank_setup_status: "registered", can_edit: false }))).toBe(false);
    expect(canSubmitBank(parseBankDetails({ status: "verified", bank_setup_status: "registered", can_edit: true,bank_submission_contract:"worker-bank-submission-v1",beneficiary_creation_on_save:false,ownership_verification_on_save:false }))).toBe(true);
  });
  it("distinguishes registration in progress from bank verification", () => { expect(parseBankDetails({ status: "pending", bank_setup_status: "registering", can_edit: true })?.setup).toBe("saved"); });
  it("deployed daily history is consolidated, never mislabeled legacy", () => {
    const item = parseHistory({ items: [{ payout_id: "daily-id", payout_type: "daily", status: "paid", status_label: "Paid", amount_inr: 1010, booking_count: 2, batch_date_ist: "2026-12-03", reference: "TEST", created_at: "2026-12-03T13:30:00Z", paid_at: "2026-12-03T14:35:00Z" }], next_cursor: null }).items[0];
    expect(historyToConsolidated(item)).toMatchObject({ kind: "daily", amount: 1010, bookingCount: 2 });
  });
  it("keeps consolidated included earnings supplied by the server", () => {
    const item = parseHistory({ items: [{ payout_id: "p1", payout_type: "daily_batch", status: "paid", status_label: "Paid", amount_inr: 1010, booking_count: 2, batch_date_ist: "2026-12-02", reference: "TEST-REFERENCE", created_at: "2026-12-02T13:30:00Z", paid_at: "2026-12-02T14:35:00Z" }], next_cursor: null }).items[0];
    const detail = { ...item, cutoffAt: null, failure: null, bookings: [400, 610].map((amount, i) => ({ bookingId: `b${i}`, earningInr: amount, completedAt: "2026-12-02T09:00:00Z", serviceEarningInr: amount, tipInr: 0, platformFeeInr: 0, payoutPath: "daily", instantSlotNo: null })) };
    expect(historyToConsolidated(item, detail)).toMatchObject({ kind: "daily", amount: 1010, reference: "TEST-REFERENCE", bookings: [{ bookingId: "b0", amount: 400 }, { bookingId: "b1", amount: 610 }] });
  });
  it("cannot label an unconfirmed payout Paid", () => { expect(payoutHistoryLabel("paid", null)).toBe("Processing"); expect(contractStatusState("held", null)).toBe("on_hold"); expect(payoutHistoryLabel("prepared", null)).toBe("Scheduled"); });
  it("does not accept a malformed success timestamp", () => { expect(payoutHistoryLabel("paid", "not-a-date")).toBe("Processing"); });
  it("does not invent a schedule for an unknown status", () => { expect(payoutHistoryLabel("unknown_future_status", null)).toBe("Awaiting payout"); });
  it("notifies only once after backend success, never while held or processing", () => {
    const seen = new Set<string>();
    expect(markConfirmedPayout(seen, "p1", "held", null)).toBe(false);
    expect(markConfirmedPayout(seen, "p1", "paid", null)).toBe(false);
    expect(markConfirmedPayout(seen, "p1", "paid", "2026-12-02T14:35:00Z")).toBe(true);
    expect(markConfirmedPayout(seen, "p1", "paid", "2026-12-02T14:35:00Z")).toBe(false);
  });
});
describe("historical cash closeout", () => {
  it("reads zero historical pending separately from new unpaid earnings", () => {
    const cutoff = "2026-01-10T00:00:00Z";
    const result = parseSummary(rawSummary(0, { historical_closeout: { cutoff_at: cutoff, pending_inr: 0 }, pending_earnings_inr: 95 }));
    expect(result.historicalCloseout).toEqual({ cutoffAt: cutoff, pendingInr: 0 });
    expect(result.pendingEarningsInr).toBe(95);
  });
  it("preserves an unresolved transfer's provider status and receipt reference", () => {
    const { items } = parseHistory({ items: [{ payout_id: "legacy1", payout_type: "legacy",
      status: "processing", status_label: "Processing", historical_disposition: "transfer_review",
      amount_inr: 200, booking_count: 1, reference: "fixture-reference",
      created_at: "2026-12-03T18:00:00Z", paid_at: null }], next_cursor: null });
    expect(historyToConsolidated(items[0])).toMatchObject({
      historicalDisposition: "transfer_review", status: "processing", reference: "fixture-reference",
    });
    expect(markConfirmedPayout(new Set(), items[0].payoutId, items[0].status, items[0].paidAt)).toBe(false);
  });
});
