/**
 * Read-only adapter for Admin `get_my_payout_info_v1` (contract v1,
 * ADMIN-PAYOUT-UI-SUPPORT-0512). Signed-in session only; never sends a worker
 * id, never calculates amounts, eligibility or schedules. Any error or
 * malformed reply returns null so callers fall back to the older RPCs.
 */
import { supabase } from "@/integrations/supabase/client";
import { PAYOUT_STATUS_TEXT, type WorkerPayoutStatus } from "@/lib/payoutStatusExplain";
import type { PayoutDisplayState } from "@/lib/payoutDisplay";
import { payoutItemTransferMethod, type TransferMethodLabel } from "@/lib/payoutTransferMethod";

export const PAYOUT_INFO_V1_KEY = "payout-info-v1";

export interface PayoutDestination { bankName: string | null; maskedAccount: string | null; ifsc: string | null }
export interface PayoutInfoItem {
  payoutId: string; payoutType: string; provider: string | null; amountInr: number; rawStatus: string;
  statusCode: string; reasonCode: string | null; reasonText: string | null; bookingCount: number;
  scheduledAt: string | null; reference: string | null; bankReference?: string | null; createdAt: string; paidAt: string | null; failedAt: string | null;
  destination: PayoutDestination | null; destinationRecorded: boolean; historical: boolean;
  /** Revision 2: bookings this payout settles; empty when not reliably recorded. */
  bookingIds: string[]; bookingIdsRecorded: boolean;
  /** Server-reported transfer method for this payout; null when not sent (older replies). */
  transferMethod: TransferMethodLabel | null;
  /** True when only the requested (not provider-confirmed) method is known. */
  transferMethodRequested: boolean;
  /** Revision 4 retry fields (display only); null/0 on older replies. */
  retryStatus: RetryStatus | null; nextRetryAt: string | null; attemptCount: number;
}
export type RetryStatus = "none" | "not_retried" | "retry_scheduled" | "retry_in_progress" | "retry_failed" | "recovered";
const RETRY: RetryStatus[] = ["none", "not_retried", "retry_scheduled", "retry_in_progress", "retry_failed", "recovered"];
const FINAL_CODES = new Set(["PAID", "PAID_IN_CASH", "ON_HOLD", "ADMIN_ACTION_REQUIRED", "BANK_REGISTRATION_REQUIRED", "BANK_DETAILS_REQUIRED", "BANK_REGISTRATION_PENDING", "UNDER_REVIEW", "REVERSED", "DISMISSED"]);

/**
 * Server status code refined by revision 4 fields, never inventing a state:
 * a scheduled/in-progress retry shows Retry scheduled / Retrying unless the server
 * already reports a final or hold code; confirmed cash settlement shows Paid in cash.
 */
export function effectiveStatusCode(code: string, retry: RetryStatus | null, cashConfirmed: boolean): string {
  if (code === "PAID" && cashConfirmed) return "PAID_IN_CASH";
  if (FINAL_CODES.has(code)) return code;
  if (retry === "retry_scheduled") return "RETRY_SCHEDULED";
  if (retry === "retry_in_progress") return "RETRYING";
  return code;
}
export interface UpcomingDaily { amountInr: number; bookingCount: number; scheduledAt: string | null; eligible: boolean; eligibilityCode: string }
export interface PayoutInfoV1 {
  payoutMode: string; bankStatusCode: string; upcomingDaily: UpcomingDaily | null; items: PayoutInfoItem[]; generatedAt: string | null;
}

type Obj = Record<string, unknown>;
class Bad extends Error {}
const bad = (f: string): never => { throw new Bad(f); };
const obj = (v: unknown, f: string): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : bad(f));
const str = (o: Obj, k: string) => (typeof o[k] === "string" && (o[k] as string).length > 0 ? (o[k] as string) : bad(k));
const strN = (o: Obj, k: string) => (o[k] == null || o[k] === "" ? null : typeof o[k] === "string" ? (o[k] as string) : bad(k));
const isoN = (o: Obj, k: string) => { const s = strN(o, k); return s && Number.isNaN(Date.parse(s)) ? bad(k) : s; };
const num = (o: Obj, k: string) => (typeof o[k] === "number" && Number.isFinite(o[k]) && (o[k] as number) >= 0 ? (o[k] as number) : bad(k));

function parseItem(v: unknown): PayoutInfoItem {
  const o = obj(v, "item");
  const recorded = o.destination_recorded === true;
  const d = recorded && o.destination != null ? obj(o.destination, "destination") : null;
  const ids = Array.isArray(o.booking_ids) ? [...new Set(o.booking_ids.filter((x): x is string => typeof x === "string" && x.length > 0))] : [];
  const idsRecorded = o.booking_ids_recorded === true && ids.length > 0;
  const tm = payoutItemTransferMethod(o);
  const retryStatus = RETRY.includes(o.retry_status as RetryStatus) ? (o.retry_status as RetryStatus) : null;
  const attemptCount = typeof o.attempt_count === "number" && Number.isInteger(o.attempt_count) && o.attempt_count >= 0 ? o.attempt_count : 0;
  const statusCode = effectiveStatusCode(str(o, "status_code"), retryStatus, o.transfer_method_source === "recorded_cash");
  return {
    payoutId: str(o, "payout_id"), payoutType: str(o, "payout_type"), provider: strN(o, "provider"),
    amountInr: num(o, "amount_inr"), rawStatus: strN(o, "raw_status") ?? "", statusCode,
    reasonCode: strN(o, "reason_code"), reasonText: strN(o, "reason_text"),
    bookingCount: idsRecorded ? ids.length : o.booking_count == null ? 0 : num(o, "booking_count"),
    bookingIds: idsRecorded ? ids : [], bookingIdsRecorded: idsRecorded,
    scheduledAt: isoN(o, "scheduled_at"), reference: strN(o, "utr") ?? strN(o, "reference"),
    bankReference: statusCode === "PAID" && isoN(o, "paid_at") && tm.method !== "Cash" ? strN(o, "utr") : null,
    createdAt: isoN(o, "created_at") ?? bad("created_at"), paidAt: isoN(o, "paid_at"), failedAt: isoN(o, "failed_at"),
    destination: d && { bankName: strN(d, "bank_name"), maskedAccount: strN(d, "masked_account"), ifsc: strN(d, "ifsc") },
    destinationRecorded: recorded && d !== null,
    historical: o.historical === true,
    transferMethod: tm.method, transferMethodRequested: tm.requested,
    retryStatus, attemptCount,
    nextRetryAt: retryStatus === "retry_scheduled" ? isoN(o, "next_retry_at") : null,
  };
}

export function parsePayoutInfoV1(raw: unknown): PayoutInfoV1 | null {
  try {
    const o = obj(raw, "root");
    if (o.contract_version !== 1) return null;
    const u = o.upcoming_daily == null ? null : obj(o.upcoming_daily, "upcoming_daily");
    return {
      payoutMode: str(o, "payout_mode"),
      bankStatusCode: str(o, "bank_status_code"),
      generatedAt: isoN(o, "generated_at"),
      upcomingDaily: u && {
        amountInr: num(u, "amount_inr"), bookingCount: u.booking_count == null ? 0 : num(u, "booking_count"),
        scheduledAt: isoN(u, "scheduled_at"), eligible: u.eligible === true, eligibilityCode: str(u, "eligibility_code"),
      },
      items: (Array.isArray(o.items) ? o.items : bad("items")).map(parseItem),
    };
  } catch { return null; }
}

type LooseRpc = (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
const defaultRpc: LooseRpc = (n, a) => (supabase.rpc as unknown as LooseRpc)(n, a);

/** Throws when unavailable so React Query marks the error and callers fall back. */
export async function readMyPayoutInfoV1(call: LooseRpc = defaultRpc): Promise<PayoutInfoV1> {
  const { data, error } = await call("get_my_payout_info_v1", { p_limit: 50 });
  if (error) throw new Error("payout_info_unavailable");
  const parsed = parsePayoutInfoV1(data);
  if (!parsed) throw new Error("payout_info_malformed");
  return parsed;
}

const STATUS_MAP: Record<string, WorkerPayoutStatus> = {
  AWAITING_PAYOUT: "awaiting", PROCESSING: "processing", WAITING_PREVIOUS_TRANSFER: "waiting_previous",
  SCHEDULED_DAILY: "scheduled", PAID: "paid", BANK_DETAILS_REQUIRED: "bank_required",
  BANK_REGISTRATION_PENDING: "registration_pending", UNDER_REVIEW: "under_review", TRANSFER_FAILED: "failed",
  SCHEDULED: "scheduled", BANK_REGISTRATION_REQUIRED: "registration_pending", RETRY_SCHEDULED: "retry_scheduled",
  RETRYING: "retrying", ON_HOLD: "on_hold", ADMIN_ACTION_REQUIRED: "admin_action", PAID_IN_CASH: "paid_cash",
  REVERSED: "reversed", DISMISSED: "reversed", FAILED: "failed", HELD: "on_hold", RETRY_IN_PROGRESS: "retrying",
};
/** Structured server code → worker status. Unknown codes → Under review. PAID still needs paid_at. */
export function statusFromCode(code: string, paidAt: string | null): WorkerPayoutStatus {
  const s = STATUS_MAP[code] ?? "under_review";
  return (s === "paid" || s === "paid_cash") && (!paidAt || !Number.isFinite(Date.parse(paidAt))) ? "under_review" : s;
}

/** Extra line for a reason code (English key; translated through displayText). */
export function reasonCodeHint(statusCode: string, reasonCode: string | null): string | null {
  if (reasonCode === "HISTORICAL_PRE_CUTOFF") return "Earlier payout. It is not new earnings.";
  if (reasonCode === "MANUAL_REVIEW") return "Didi Now is checking this payout.";
  if (statusCode === "TRANSFER_FAILED" && reasonCode && reasonCode !== "PROVIDER_FAILED") return "Didi Now will check this and contact you if needed.";
  return null;
}

export const ELIGIBILITY_TEXT: Record<string, string> = {
  ELIGIBLE: "Will be sent at the scheduled time",
  NOTHING_DUE: "No upcoming payout",
  BANK_DETAILS_REQUIRED: "Bank details required",
  BANK_REGISTRATION_PENDING: "Bank registration pending",
  UNDER_REVIEW: "Under review",
};
export const eligibilityText = (code: string) => ELIGIBILITY_TEXT[code] ?? "Under review";

/** Bank status code → worker text; READY shows nothing. Unknown → Under review. */
export function bankStatusText(code: string): string | null {
  if (code === "READY") return null;
  return ELIGIBILITY_TEXT[code] && code !== "ELIGIBLE" && code !== "NOTHING_DUE" ? ELIGIBILITY_TEXT[code] : "Under review";
}

/** "Nothing due" means show "No upcoming payout", never ₹0. */
export const hasUpcomingDaily = (u: UpcomingDaily | null): u is UpcomingDaily =>
  !!u && u.amountInr > 0 && u.eligibilityCode !== "NOTHING_DUE";

export const CODE_STATE: Record<WorkerPayoutStatus, PayoutDisplayState> = {
  reversed: "reversed", awaiting: "awaiting", processing: "processing", waiting_previous: "processing", scheduled: "awaiting", paid: "paid",
  bank_required: "on_hold", registration_pending: "on_hold", under_review: "on_hold", failed: "failed",
  retry_scheduled: "processing", retrying: "processing", on_hold: "on_hold", admin_action: "on_hold", paid_cash: "paid",
};

/** One display for every screen: badge state, label and short hint (English keys). */
export function codedPayoutDisplay(i: Pick<PayoutInfoItem, "statusCode" | "reasonCode" | "paidAt">) {
  const s = statusFromCode(i.statusCode, i.paidAt);
  return { status: s, state: CODE_STATE[s], label: PAYOUT_STATUS_TEXT[s].label, hint: reasonCodeHint(i.statusCode, i.reasonCode) ?? PAYOUT_STATUS_TEXT[s].hint };
}

/**
 * Payout for a booking: recorded booking_ids first; otherwise the booking's own
 * worker_payouts id, only when that payout has no recorded list (never guessed).
 * Bookings outside the returned history get undefined → caller keeps its old status.
 */
export function findPayoutForBooking(items: PayoutInfoItem[] | undefined, bookingId: string, payoutId?: string | null): PayoutInfoItem | undefined {
  if (!items) return undefined;
  const byIds = items.find(i => i.bookingIdsRecorded && i.bookingIds.includes(bookingId));
  if (byIds) return byIds;
  return payoutId ? items.find(i => i.payoutId === payoutId && !i.bookingIdsRecorded) : undefined;
}
