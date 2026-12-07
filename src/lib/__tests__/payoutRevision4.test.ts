import { describe, it, expect } from "vitest";
import { parsePayoutInfoV1, codedPayoutDisplay, findPayoutForBooking, effectiveStatusCode } from "@/lib/payoutInfoV1";
import { payoutEventType, payoutEventDedupeKey, shouldShowPayoutEvent, payoutEventText } from "@/lib/payoutEvents";

const ID = "11111111-2222-4333-8444-555555555555";
const base = (extra: Record<string, unknown> = {}) => ({
  payout_id: ID, payout_type: "instant", amount_inr: 500, status_code: "PROCESSING", created_at: "2026-12-07T10:00:00Z", ...extra,
});
const one = (extra: Record<string, unknown> = {}) =>
  parsePayoutInfoV1({ contract_version: 1, payout_mode: "instant", bank_status_code: "READY", items: [base(extra)] })!.items[0];

describe("revision 4 per-payout transfer method", () => {
  it("new NEFT payout confirmed by provider", () => {
    const i = one({ transfer_method_source: "provider_confirmed", actual_transfer_method: "NEFT", requested_transfer_method: "NEFT", transfer_method: "NEFT" });
    expect([i.transferMethod, i.transferMethodRequested]).toEqual(["NEFT", false]);
  });
  it("requested IMPS but actually NEFT shows NEFT", () => {
    const i = one({ transfer_method_source: "provider_confirmed", actual_transfer_method: "NEFT", requested_transfer_method: "IMPS", transfer_method: "NEFT" });
    expect(i.transferMethod).toBe("NEFT");
  });
  it("only requested method is labelled as requested", () => {
    const i = one({ transfer_method_source: "requested", requested_transfer_method: "NEFT", transfer_method: "NEFT" });
    expect([i.transferMethod, i.transferMethodRequested]).toEqual(["NEFT", true]);
  });
  it("historical IMPS and UPI keep their own method", () => {
    expect(one({ transfer_method_source: "provider_confirmed", actual_transfer_method: "IMPS", transfer_method: "IMPS" }).transferMethod).toBe("IMPS");
    expect(one({ transfer_method_source: "provider_confirmed", actual_transfer_method: "UPI", transfer_method: "UPI" }).transferMethod).toBe("UPI");
  });
  it("missing method shows nothing (never the programme NEFT setting)", () => {
    expect(one({ transfer_method_source: null, transfer_method: null }).transferMethod).toBeNull();
  });
  it("confirmed cash settlement shows Paid in cash", () => {
    const i = one({ status_code: "PAID", paid_at: "2026-12-07T11:00:00Z", transfer_method_source: "recorded_cash", actual_transfer_method: "CASH" });
    expect(i.transferMethod).toBe("Cash");
    expect(codedPayoutDisplay(i).label).toBe("Paid in cash");
  });
  it("cash without paid_at is not shown as paid", () => {
    const i = one({ status_code: "PAID", transfer_method_source: "recorded_cash" });
    expect(codedPayoutDisplay(i).state).not.toBe("paid");
  });
});

describe("revision 4 retry statuses", () => {
  it("scheduled retry shows Retry scheduled with server time", () => {
    const i = one({ status_code: "TRANSFER_FAILED", retry_status: "retry_scheduled", next_retry_at: "2026-12-07T14:30:00Z", attempt_count: 1 });
    expect(codedPayoutDisplay(i).label).toBe("Retry scheduled");
    expect(i.nextRetryAt).toBe("2026-12-07T14:30:00Z");
  });
  it("no retry time unless backend sends one for a scheduled retry", () => {
    expect(one({ retry_status: "retry_in_progress", next_retry_at: "2026-12-07T14:30:00Z" }).nextRetryAt).toBeNull();
    expect(one({ status_code: "TRANSFER_FAILED", retry_status: "retry_scheduled" }).nextRetryAt).toBeNull();
  });
  it("retry in progress shows Retrying; failed after attempts shows failed", () => {
    expect(codedPayoutDisplay(one({ retry_status: "retry_in_progress", attempt_count: 2 })).label).toBe("Retrying");
    expect(codedPayoutDisplay(one({ status_code: "TRANSFER_FAILED", retry_status: "retry_failed", attempt_count: 3 })).state).toBe("failed");
  });
  it("recovered payout is Paid only with paid_at", () => {
    expect(codedPayoutDisplay(one({ status_code: "PAID", paid_at: "2026-12-07T11:00:00Z", retry_status: "recovered", attempt_count: 2 })).state).toBe("paid");
  });
  it("hold and admin codes win over retry fields", () => {
    expect(effectiveStatusCode("ON_HOLD", "retry_scheduled", false)).toBe("ON_HOLD");
    expect(effectiveStatusCode("ADMIN_ACTION_REQUIRED", "retry_in_progress", false)).toBe("ADMIN_ACTION_REQUIRED");
    expect(codedPayoutDisplay(one({ status_code: "BANK_REGISTRATION_REQUIRED" })).label).toBe("Bank registration required");
  });
  it("consolidated payout: every booking gets the same status, never matched by amount", () => {
    const items = parsePayoutInfoV1({ contract_version: 1, payout_mode: "daily", bank_status_code: "READY", items: [
      base({ payout_type: "daily_batch", booking_ids: ["b1", "b2", "b3"], booking_ids_recorded: true, status_code: "PAID", paid_at: "2026-12-07T14:31:00Z" }),
    ] })!.items;
    for (const b of ["b1", "b2", "b3"]) expect(codedPayoutDisplay(findPayoutForBooking(items, b)!).state).toBe("paid");
    expect(findPayoutForBooking(items, "b9")).toBeUndefined();
  });
  it("older replies without revision 4 fields still parse", () => {
    const i = one();
    expect([i.retryStatus, i.nextRetryAt, i.attemptCount]).toEqual([null, null, 0]);
  });
});

describe("payout notification events", () => {
  const ev = (type: string, extra: Record<string, unknown> = {}) => ({ type, notification_type: type, payout_id: ID, attempt_no: "1", show_overlay: "false", ...extra });
  it("recognises every new and existing event by type or notification_type", () => {
    for (const t of ["PAYOUT_INITIATED", "PAYOUT_PROCESSING", "PAYOUT_RETRY_SCHEDULED", "PAYOUT_RECOVERED", "BANK_REGISTRATION_REQUIRED", "PAYOUT_SUCCESS", "DAILY_SUCCESS", "DAILY_SCHEDULED", "PAYOUT_FAILED"]) {
      expect(payoutEventType({ type: t })).toBe(t);
      expect(payoutEventType({ notification_type: t })).toBe(t);
    }
    expect(payoutEventType({ type: "BOOKING_ALERT" })).toBeNull();
  });
  it("PAYOUT_RECOVERED and PAYOUT_SUCCESS for one payout give one alert", () => {
    const shown = new Set<string>();
    const deliver = (d: Record<string, unknown>) => { if (!shouldShowPayoutEvent(d, k => shown.has(k))) return false; shown.add(payoutEventDedupeKey(d)!); return true; };
    expect(deliver(ev("PAYOUT_SUCCESS", { attempt_no: "2" }))).toBe(true);
    expect(deliver(ev("PAYOUT_RECOVERED", { attempt_no: "2" }))).toBe(false);
    expect(deliver(ev("PAYOUT_SUCCESS"))).toBe(false);
  });
  it("retries notify per attempt; exact repeats and late states after success are dropped", () => {
    const shown = new Set<string>();
    const deliver = (d: Record<string, unknown>) => { if (!shouldShowPayoutEvent(d, k => shown.has(k))) return false; shown.add(payoutEventDedupeKey(d)!); return true; };
    expect(deliver(ev("PAYOUT_RETRY_SCHEDULED", { attempt_no: "1", next_retry_at: "2026-12-07T14:30:00Z" }))).toBe(true);
    expect(deliver(ev("PAYOUT_RETRY_SCHEDULED", { attempt_no: "1" }))).toBe(false);
    expect(deliver(ev("PAYOUT_PROCESSING", { attempt_no: "2" }))).toBe(true);
    expect(deliver(ev("PAYOUT_RECOVERED", { attempt_no: "2" }))).toBe(true);
    expect(deliver(ev("PAYOUT_PROCESSING", { attempt_no: "2" }))).toBe(false);
    expect(deliver(ev("PAYOUT_FAILED", { attempt_no: "3" }))).toBe(false);
    expect(deliver(ev("INSTANT_ONE_LEFT"))).toBe(true);
  });
  it("malformed payout id is never shown", () => {
    expect(payoutEventDedupeKey({ type: "PAYOUT_PROCESSING", payout_id: "x" })).toBeNull();
  });
  it("uses the backend text in the worker's language", () => {
    const d = { title_en: "Payout started", body_en: "₹500 sent", title_hi: "भुगतान शुरू", body_hi: "₹500 भेजे गए", title_te: "చెల్లింపు ప్రారంభం", body_te: "₹500 పంపబడింది", title: "Payout started", body: "₹500 sent" };
    expect(payoutEventText(d, "hi")).toEqual({ title: "भुगतान शुरू", body: "₹500 भेजे गए" });
    expect(payoutEventText(d, "te")!.title).toBe("చెల్లింపు ప్రారంభం");
    expect(payoutEventText({ title: "A", body: "B" }, "te")).toEqual({ title: "A", body: "B" });
    expect(payoutEventText({}, "en")).toBeNull();
  });
});
