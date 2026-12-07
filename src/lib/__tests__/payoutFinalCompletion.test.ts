import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { PAYOUT_READ_KEYS, refreshPayoutReads } from "@/lib/payoutRefresh";
import { SUCCESS_TYPES, LIFECYCLE_TYPES, payoutEventType, payoutEventDedupeKey, payoutEventForWorker, payoutEventIsCurrent, payoutEventOrder, payoutEventIsNewer, shouldShowPayoutEvent } from "@/lib/payoutEvents";
import { parseHistory, historyToConsolidated } from "@/lib/hybridPayoutApi";
import { parsePayoutInfoV1, codedPayoutDisplay, findPayoutForBooking } from "@/lib/payoutInfoV1";
import { parsePayoutV2Status } from "@/lib/payoutV2Status";
import { payoutPhase } from "@/lib/payoutPhase";
import { readBookingPayouts } from "@/lib/bookingPayoutRead";
import { fetchAllPages } from "@/lib/workerPayoutsApi";
import { payoutHoldDisplay } from "@/lib/payoutHoldDisplay";

const W = "11111111-2222-4333-8444-555555555555", P = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const NOW = Date.parse("2026-12-07T14:00:00Z");
const ev = (type: string, extra: Record<string, unknown> = {}) => ({ type, worker_id: W, payout_id: P, attempt_no: "1", event_at: "2026-12-07T14:00:00Z", ...extra });
const history = (extra: Record<string, unknown> = {}) => parseHistory({ items: [{ payout_id: P, payout_type: "instant", status: "processing", status_label: "Processing", amount_inr: 300, booking_count: 1, created_at: "2026-12-07T13:00:00Z", ...extra }], next_cursor: null }).items[0];
const info = (extra: Record<string, unknown> = {}) => {
  const parsed = parsePayoutInfoV1({ contract_version: 1, payout_mode: "instant", bank_status_code: "READY", items: [{ payout_id: P, payout_type: "instant", status_code: "PROCESSING", amount_inr: 300, created_at: "2026-12-07T13:00:00Z", ...extra }] });
  if (!parsed) throw new Error("invalid fixture");
  return parsed.items[0];
};

describe("final payout event delivery rules (same foreground/background/cold-start input)", () => {
  for (const t of [...SUCCESS_TYPES, ...LIFECYCLE_TYPES]) it(`handles ${t} using either backend identifier`, () => {
    expect(payoutEventType({ notification_type: t })).toBe(t);
    expect(payoutEventDedupeKey(ev(t))).not.toBeNull();
  });
  it("requires the verified worker ID, not an auth UID or another worker", () => {
    expect(payoutEventForWorker(ev("PAYOUT_SUCCESS"), W)).toBe(true);
    expect(payoutEventForWorker(ev("PAYOUT_SUCCESS"), P)).toBe(false);
    expect(payoutEventForWorker({ type: "PAYOUT_SUCCESS" }, W)).toBe(false);
  });
  it("drops status alerts at their five-minute expiry and success alerts after a day", () => {
    expect(payoutEventIsCurrent(ev("PAYOUT_PROCESSING"), NOW + 299999)).toBe(true);
    expect(payoutEventIsCurrent(ev("PAYOUT_PROCESSING"), NOW + 300000)).toBe(false);
    expect(payoutEventIsCurrent(ev("PAYOUT_SUCCESS"), NOW + 86400000)).toBe(false);
  });
  it("rejects invalid, future and explicitly expired dates", () => {
    expect(payoutEventIsCurrent(ev("PAYOUT_SUCCESS", { event_at: "bad" }), NOW)).toBe(false);
    expect(payoutEventIsCurrent(ev("PAYOUT_SUCCESS", { event_at: "2026-12-08T14:00:00Z" }), NOW)).toBe(false);
    expect(payoutEventIsCurrent(ev("PAYOUT_SUCCESS", { expires_at: "2026-12-07T14:00:00Z" }), NOW)).toBe(false);
  });
  it("does not alert success when backend says processing", () => {
    expect(payoutEventIsCurrent(ev("PAYOUT_SUCCESS", { payout_status: "processing" }), NOW)).toBe(false);
    expect(payoutEventIsCurrent(ev("PAYOUT_SUCCESS", { payout_status: "paid" }), NOW)).toBe(true);
    expect(payoutEventIsCurrent(ev("PAYOUT_FAILED", { payout_status: "paid" }), NOW)).toBe(false);
  });
  it("expires retry alerts when their backend retry time arrives", () => {
    expect(payoutEventIsCurrent(ev("PAYOUT_RETRY_SCHEDULED", { next_retry_at: "2026-12-07T14:01:00Z" }), NOW + 60000)).toBe(false);
  });
  it("daily alerts without payout IDs work and expire at the indicated 8 PM IST batch", () => {
    const d = ev("DAILY_SCHEDULED", { payout_id: "", batch_date_ist: "2026-12-07" });
    expect(payoutEventDedupeKey(d)).not.toBeNull();
    expect(payoutEventIsCurrent(d, Date.parse("2026-12-07T14:29:59Z"))).toBe(true);
    expect(payoutEventIsCurrent(d, Date.parse("2026-12-07T14:30:00Z"))).toBe(false);
  });
  it("bank registration events can be account-only and keep corrected-bank events distinct", () => {
    expect(payoutEventDedupeKey(ev("BANK_REGISTERED", { payout_id: "" }))).not.toBeNull();
    expect(payoutEventDedupeKey(ev("BANK_REGISTRATION_REQUIRED", { payout_id: "" }))).not.toBeNull();
  });
  it("does not regress to an earlier attempt or older lifecycle state", () => {
    const prior = payoutEventOrder(ev("PAYOUT_RETRY_SCHEDULED", { attempt_no: "2" }));
    expect(payoutEventIsNewer(ev("PAYOUT_PROCESSING", { attempt_no: "1" }), prior)).toBe(false);
    expect(payoutEventIsNewer(ev("PAYOUT_INITIATED", { attempt_no: "2" }), prior)).toBe(false);
    expect(payoutEventIsNewer(ev("PAYOUT_PROCESSING", { attempt_no: "3" }), prior)).toBe(true);
  });
  it("normalizes attempt numbers and dedupes recovered/success in either order", () => {
    expect(payoutEventDedupeKey(ev("PAYOUT_FAILED", { attempt_no: "01" }))).toBe(payoutEventDedupeKey(ev("PAYOUT_FAILED")));
    for (const first of ["PAYOUT_RECOVERED", "PAYOUT_SUCCESS"]) {
      const key = payoutEventDedupeKey(ev(first));
      expect(shouldShowPayoutEvent(ev(first === "PAYOUT_SUCCESS" ? "PAYOUT_RECOVERED" : "PAYOUT_SUCCESS"), k => k === key)).toBe(false);
    }
  });
});

describe("revision 4 across both payout history APIs", () => {
  for (const method of ["NEFT", "IMPS", "UPI"] as const) it(`preserves individual ${method} records on the paginated API`, () => {
    const i = history({ transfer_method_source: "provider_confirmed", actual_transfer_method: method });
    expect(historyToConsolidated(i).transferMethod).toBe(method);
  });
  it("provider-confirmed NEFT wins over requested IMPS and UTR wins over legacy reference", () => {
    const i = history({ transfer_method_source: "provider_confirmed", actual_transfer_method: "NEFT", requested_transfer_method: "IMPS", utr: "UTR-FINAL", reference: "OLD" });
    expect([i.transferMethod, i.transferMethodRequested, i.reference]).toEqual(["NEFT", false, "UTR-FINAL"]);
    expect(info({ utr: "UTR-FINAL", reference: "OLD" }).reference).toBe("UTR-FINAL");
  });
  it("keeps requested-only methods labelled and missing methods unknown", () => {
    expect(history({ transfer_method_source: "requested", requested_transfer_method: "IMPS" }).transferMethodRequested).toBe(true);
    expect(history().transferMethod).toBeNull();
  });
  it("confirmed cash still requires paid_at and recovered alone never authorizes Paid", () => {
    const cash = history({ status: "paid", paid_at: "2026-12-07T13:01:00Z", transfer_method_source: "recorded_cash", transfer_method: "CASH" });
    expect(historyToConsolidated(cash).statusCode).toBe("PAID_IN_CASH");
    expect(codedPayoutDisplay(info({ status_code: "PAID_IN_CASH" })).state).not.toBe("paid");
    expect(codedPayoutDisplay(info({ retry_status: "recovered" })).state).not.toBe("paid");
  });
  it("dedupes exact booking IDs and shares confirmed state across a consolidated payout", () => {
    const i = info({ status_code: "PAID", paid_at: "2026-12-07T13:01:00Z", booking_ids_recorded: true, booking_ids: ["b1", "b2", "b1"] });
    expect(i.bookingCount).toBe(2);
    for (const id of ["b1", "b2"]) expect(findPayoutForBooking([i], id)?.statusCode).toBe("PAID");
    expect(findPayoutForBooking([i], "b3", P)).toBeUndefined();
  });
  it("paginated recovery status and retry time are retained without exposing provider failure codes", () => {
    const i = history({ status: "failed", retry_status: "retry_scheduled", next_retry_at: "2026-12-07T14:30:00Z", attempt_count: 3, failure_reason: "BANK_GATEWAY_ERROR" });
    expect(historyToConsolidated(i)).toMatchObject({ statusCode: "RETRY_SCHEDULED", nextRetryAt: "2026-12-07T14:30:00Z" });
    expect(history({ retry_status: "retry_failed", next_retry_at: "2026-12-07T14:30:00Z" }).nextRetryAt).toBeNull();
  });
});

describe("new worker programme remains backend-owned", () => {
  const state = (paid: number, reserved: number, mode = "instant") => parsePayoutV2Status({ instant_rail: "cashfree_neft", transfer_method: "NEFT", payout_mode: mode, bank_eligible: true, successful_instant_count: paid, instant_limit: 10, reserved_count: reserved, remaining_allowance: 10 - paid, available_instant_slots: 10 - paid - reserved, next_scheduled_payout_at: "2026-12-07T14:30:00Z", totals_inr: { paid: paid * 300, processing: reserved * 300, held: 0, pending: 0, failed: 0, unpaid: reserved * 300 } });
  it("0/10 remains zero after initiation/processing/retry; only confirmed backend counter updates to one", () => {
    for (const reserved of [0, 1, 1]) expect(state(0, reserved)?.successfulInstantCount).toBe(0);
    expect(state(1, 0)?.successfulInstantCount).toBe(1);
    expect(state(1, 0)?.remainingAllowance).toBe(9);
  });
  it("9/10 then 10/10 follows backend daily mode at 8 PM IST", () => {
    for (const n of [0, 9, 10]) {
      const s = state(n, 0, n === 10 ? "daily" : "instant");
      if (!s) throw new Error("invalid fixture");
      expect(payoutPhase({ mode: s.payoutMode, successful: s.successfulInstantCount, limit: s.instantLimit, remaining: s.remainingAllowance, bankReady: s.bankEligible }).phase).toBe(n === 10 ? "daily" : "instant");
      expect(s.nextScheduledPayoutAt).toBe("2026-12-07T14:30:00Z");
    }
  });
  it("notifications and bank saves refresh every payout read, including details and readiness", async () => {
    const client = new QueryClient();
    for (const key of PAYOUT_READ_KEYS) client.setQueryData([key, W], { value: 1 });
    await refreshPayoutReads(client);
    for (const key of PAYOUT_READ_KEYS) expect(client.getQueryState([key, W])?.isInvalidated).toBe(true);
  });
});

describe("older booking history and complete totals", () => {
  it("reads later cursor pages and maps consolidated bookings by exact IDs", async () => {
    const calls: (string | null)[] = [];
    const result = await readBookingPayouts([{ bookingId: "old-b1" }, { bookingId: "old-b2" }], async cursor => {
      calls.push(cursor);
      return cursor ? { items: [history({ payout_type: "daily_batch", booking_ids: ["old-b1", "old-b2"], transfer_method_source: "provider_confirmed", actual_transfer_method: "IMPS", status: "paid", paid_at: "2026-12-07T13:01:00Z" })], nextCursor: null } : { items: [], nextCursor: "older" };
    });
    expect(calls).toEqual([null, "older"]);
    expect(findPayoutForBooking(result, "old-b2")?.transferMethod).toBe("IMPS");
    expect(codedPayoutDisplay(result[0]).state).toBe("paid");
  });
  it("never substitutes payout-ID matching when a recorded list contradicts the booking", async () => {
    const result = await readBookingPayouts([{ bookingId: "b-other", payoutId: P }], async () => ({ items: [history({ booking_ids: ["b-owned"] })], nextCursor: null }));
    expect(result).toEqual([]);
  });
  it("supports exact legacy payout IDs and refuses repeated cursors", async () => {
    const result = await readBookingPayouts([{ bookingId: "b-legacy", payoutId: P }], async () => ({ items: [history()], nextCursor: null }));
    expect(result[0].payoutId).toBe(P);
    await expect(readBookingPayouts([{ bookingId: "b-missing" }], async () => ({ items: [], nextCursor: "loop" }))).rejects.toThrow("payout_cursor_repeated");
  });
  it("does not report truncated financial totals as complete", async () => {
    await expect(fetchAllPages(async () => ({ data: [{ id: "p" }] as never, error: null }), 1, 2)).rejects.toThrow("payout_history_incomplete");
  });
});

describe("safer worker-facing payout holds", () => {
  it("partner-bank registration failures do not ask workers to replace valid bank details", () => {
    expect(payoutHoldDisplay("Correction Required: BENE_NOT_REGISTERED").bankCorrection).toBe(false);
    expect(payoutHoldDisplay("Correction Required: BENE_NOT_REGISTERED").text).toBe("Bank registration with Cashfree is pending.");
  });
  it("provider outages and low wallet balance are not worker bank corrections", () => {
    for (const code of ["BANK_GATEWAY_ERROR", "INSUFFICIENT_BALANCE", "NPCI_UNAVAILABLE"]) expect(payoutHoldDisplay(`Correction Required: ${code}`).bankCorrection).toBe(false);
    expect(payoutHoldDisplay("Correction Required: INVALID_IFSC_FAIL").bankCorrection).toBe(true);
  });
  it("unknown technical failure codes use a safe review explanation", () => {
    expect(payoutHoldDisplay("Correction Required: UNKNOWN_PROVIDER_CODE")).toEqual({ text: "Didi Now is checking this payout.", bankCorrection: false });
    expect(payoutHoldDisplay(null)).toEqual({ text: null, bankCorrection: false });
  });
});