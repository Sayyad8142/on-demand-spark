/**
 * Revised "first N instant UPI payouts, then daily Cashfree bank" policy — display only.
 * Shown only when BOTH the app switch is on AND the Admin summary reports an enabled
 * `upi_programme` block. Every count, status and time comes from the server; anything
 * missing or malformed returns null so the existing payout screens stay unchanged.
 */
export const UPI_POLICY_UI_ENABLED = false;

export type UpiStatus = "verified" | "pending" | "failed" | "not_added";
export interface UpiProgrammeView {
  limit: number;
  used: number;
  remaining: number;
  upiStatus: UpiStatus;
  maskedUpiId: string | null;
  settlementTimeIst: string | null;
  holdReason: string | null;
}
type Obj = Record<string, unknown>;
const nat = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : null);
const STATUSES: UpiStatus[] = ["verified", "pending", "failed", "not_added"];

export function parseUpiProgramme(raw: unknown, switchOn: boolean = UPI_POLICY_UI_ENABLED): UpiProgrammeView | null {
  if (!switchOn || !raw || typeof raw !== "object") return null;
  const p = (raw as Obj).upi_programme as Obj | undefined;
  if (!p || typeof p !== "object" || p.enabled !== true || p.provider !== "razorpayx") return null;
  const limit = nat(p.limit), used = nat(p.successful_count), remaining = nat(p.remaining_count);
  if (limit === null || limit === 0 || used === null || remaining === null) return null;
  const upiStatus = STATUSES.includes(p.upi_status as UpiStatus) ? (p.upi_status as UpiStatus) : null;
  if (!upiStatus) return null;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  return { limit, used, remaining, upiStatus, maskedUpiId: str(p.masked_upi_id), settlementTimeIst: str(p.settlement_time_ist), holdReason: str(p.hold_reason) };
}

/** Third and fourth-of-five style reminders: the two payouts before the last; "completed" once none remain. */
export function upiReminder(v: UpiProgrammeView, bankReady: boolean): "none" | "add_bank" | "completed" {
  if (bankReady) return "none";
  if (v.remaining === 0 && v.used >= v.limit) return "completed";
  if (v.limit >= 3 && (v.used === v.limit - 2 || v.used === v.limit - 1)) return "add_bank";
  return "none";
}
