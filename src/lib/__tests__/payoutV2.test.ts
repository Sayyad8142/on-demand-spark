import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSignupUpi, holdSignupUpi, isValidUpi, maskUpi, peekSignupUpi, registerWorkerV2, validateSignupPayment } from "../bankOnboarding";
import { contractStatusState, createHybridPayoutClient, historyToConsolidated, markConfirmedPayout, parseHistory, parseSummary, payoutHistoryLabel, summaryToDailyView, summaryToInstantView } from "../hybridPayoutApi";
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
afterEach(clearSignupUpi);

describe("new-worker payment requirements", () => {
  it("allows bank-only", () => { expect(validateSignupPayment(bank, "")).toBeNull(); });
  it("allows UPI-only", () => { expect(validateSignupPayment(blank, "worker@bank")).toBeNull(); });
  it("allows both methods", () => { expect(validateSignupPayment(bank, "worker@bank")).toBeNull(); });
  it("refuses neither method", async () => {
    expect(validateSignupPayment(blank, " ")).not.toBeNull();
    const rpc = vi.fn();
    expect(await registerWorkerV2({ ...base, bank: null }, rpc)).toEqual({ ok: false, error: "payment_details_required" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("does not ignore partially entered bank details even with valid UPI", () => { expect(validateSignupPayment({ ...blank, holder: "Test Worker" }, "worker@bank")).toBe("Account number must be 9–18 digits"); });
  it("requires matching bank confirmation", () => { expect(validateSignupPayment({ ...bank, confirmation: "999999999999" }, "")).toBe("Account numbers do not match"); });
  it("does not treat malformed UPI as a valid method", () => {
    for (const value of ["worker", "worker@", "@bank", "worker @bank"]) expect(isValidUpi(value)).toBe(false);
    expect(validateSignupPayment(bank, "worker@")).toBe("Please enter a valid UPI ID");
  });
  it("preserves reliable leading-zero OCR in both inputs", () => { expect(scanToForm({ holder: null, account: "001234567890", ifsc: null, bankName: null })).toMatchObject({ account: "001234567890", confirmation: "001234567890" }); });
  it("keeps UPI in memory through OTP and clears it afterwards", () => { holdSignupUpi(" test@bank "); expect(peekSignupUpi()).toBe("test@bank"); clearSignupUpi(); expect(peekSignupUpi()).toBe(""); });
  it("masks the UPI destination", () => { expect(maskUpi("worker@bank")).toBe("w••••@bank"); });
  it("refuses UPI when the deployed service would silently discard it", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { collect_worker_upi: false }, error: null });
    expect(await registerWorkerV2({ ...base, bank: null, upiId: "worker@bank" }, rpc)).toEqual({ ok: false, error: "upi_save_unavailable" });
    expect(rpc.mock.calls.map(call => call[0])).toEqual(["get_worker_payout_onboarding_config"]);
  });
  it("supports UPI-only when the authenticated collection contract is available", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { collect_worker_upi: true }, error: null }).mockResolvedValueOnce({ ...success, data: { ...success.data, bank_details_provided: false } });
    expect(await registerWorkerV2({ ...base, bank: null, upiId: "worker@bank" }, rpc)).toMatchObject({ ok: true, bankDetailsProvided: false });
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_upi_id: "worker@bank", p_account_number: null });
    expect(rpc.mock.calls.map(call => call[0])).toEqual(["get_worker_payout_onboarding_config", "register_worker_v2"]);
  });
  it("sends both methods through the existing registration contract only", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { collect_worker_upi: true }, error: null }).mockResolvedValueOnce(success);
    await registerWorkerV2({ ...base, bank, upiId: "worker@bank" }, rpc);
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_upi_id: "worker@bank", p_account_number: "001234567890" });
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
  it("does not spend the final slot for a reserved transfer", () => {
    const s = parseSummary(rawSummary(9, { reserved_count: 1 }));
    expect(summaryToInstantView(s)).toMatchObject({ slotsSettled: 9, slotsRemaining: 1, slotsReserved: 1 });
    expect(s.payoutMode).toBe("instant");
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
  it("never defaults a missing server time to 7 or 8 PM", () => { expect(formatSettlementTime(null)).toBeNull(); expect(formatSettlementTime("20:99")).toBeNull(); });
  it("retains held and pending balances separately from paid", () => { expect(parseSummary(rawSummary(3))).toMatchObject({ pendingEarningsInr: 1010, totalsInr: { held: 410, paid: 500 } }); });
  it("leaves existing workers eligible to work without payout details", () => { expect(readinessAllowsBookings({ workerId: "w", ready: false, enforced: true, hasBankDetails: false, beneficiaryRegistered: false, adminApproved: true, missing: ["bank_details"], verificationStatus: null, accountLast4: null, bankName: null })).toBe(true); });
  it("does not manufacture a zero balance on a backend error", async () => {
    const client = createHybridPayoutClient(vi.fn().mockResolvedValue({ data: null, error: { message: "offline" } }), true);
    await expect(client.getSummary()).rejects.toMatchObject({ code: "network" });
  });
});

describe("payment states and history", () => {
  it("permits bank corrections only when the server allows them", () => {
    const parsed = parseBankDetails({ status: "verification_failed", bank_setup_status: "needs_correction", can_edit: true, failure_reason: "incomplete_or_invalid_details" });
    expect(parsed?.setup).toBe("correction"); expect(canSubmitBank(parsed)).toBe(true);
  });
  it("never unlocks a registered or verified account", () => {
    expect(canSubmitBank(parseBankDetails({ status: "pending", bank_setup_status: "registered", can_edit: false }))).toBe(false);
    expect(canSubmitBank(parseBankDetails({ status: "verified", bank_setup_status: "registered", can_edit: true }))).toBe(false);
  });
  it("distinguishes registration in progress from bank verification", () => { expect(parseBankDetails({ status: "pending", bank_setup_status: "registering", can_edit: true })?.setup).toBe("saved"); });
  it("keeps consolidated included earnings supplied by the server", () => {
    const item = parseHistory({ items: [{ payout_id: "p1", payout_type: "daily_batch", status: "paid", status_label: "Paid", amount_inr: 1010, booking_count: 2, batch_date_ist: "2026-12-02", reference: "TEST-REFERENCE", created_at: "2026-12-02T14:30:00Z", paid_at: "2026-12-02T14:35:00Z" }], next_cursor: null }).items[0];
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