/**
 * Revised "first N instant UPI payouts, then daily (server time) Cashfree bank" policy — display only.
 * Shown automatically whenever Admin's `get_my_payout_summary` returns a valid
 * `upi_instant { limit, successful, reserved, remaining, live }` block (contract rev. 3 Dec 2026).
 * Every count, status and time comes from the server; malformed data returns null.
 */
export interface UpiProgrammeView {
  limit: number;
  used: number;
  reserved: number;
  remaining: number;
  live: boolean;
}
type Obj = Record<string, unknown>;
const nat = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : null);

export function parseUpiProgramme(raw: unknown): UpiProgrammeView | null {
  if (!raw || typeof raw !== "object") return null;
  const p = (raw as Obj).upi_instant as Obj | undefined;
  if (!p || typeof p !== "object" || Array.isArray(p) || typeof p.live !== "boolean") return null;
  const limit = nat(p.limit), used = nat(p.successful), reserved = nat(p.reserved), remaining = nat(p.remaining);
  if (limit === null || limit === 0 || used === null || reserved === null || remaining === null) return null;
  return { limit, used, reserved, remaining, live: p.live };
}

/** Saved / invalid / execution-pending / active. The backend reports no UPI verification, so "verified" is never claimed. */
export type UpiState = "not_added" | "saved_pending_activation" | "active" | "invalid";
export function upiState(maskedUpiId: string | null, live: boolean, lastSaveRejected = false): UpiState {
  if (lastSaveRejected) return "invalid";
  if (!maskedUpiId) return "not_added";
  return live ? "active" : "saved_pending_activation";
}
export const UPI_STATE_TEXT: Record<UpiState, string> = {
  not_added: "Not added",
  saved_pending_activation: "Saved — instant UPI payouts not active yet",
  active: "Saved — instant UPI payouts active",
  invalid: "Invalid UPI ID — please correct it",
};

/** Reminders for the two payouts before the last; "completed" once all are used. */
export function upiReminder(v: UpiProgrammeView, bankReady: boolean): "none" | "add_bank" | "completed" {
  if (bankReady) return "none";
  if (v.remaining === 0 && v.used >= v.limit) return "completed";
  if (v.limit >= 3 && (v.used === v.limit - 2 || v.used === v.limit - 1)) return "add_bank";
  return "none";
}

/** "20:00:00" → "8:00 PM" (server time, IST). Null when malformed. */
export function formatIstTime(t: string | null | undefined): string | null {
  const m = typeof t === "string" ? /^(\d{2}):(\d{2})/.exec(t) : null;
  if (!m) return null;
  const h = Number(m[1]), min = m[2];
  if (h > 23 || Number(min) > 59) return null;
  return `${h % 12 || 12}:${min} ${h < 12 ? "AM" : "PM"}`;
}
