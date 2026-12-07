/**
 * Display-only transfer method label from the Admin backend's own fields.
 * The app never chooses, guesses or overrides a transfer method: an explicit
 * server field wins, then the server rail; anything unknown shows nothing.
 */
export type TransferMethodLabel = "NEFT" | "IMPS" | "UPI" | "Cash" | "Bank transfer";

const BY_VALUE: Record<string, TransferMethodLabel> = {
  neft: "NEFT", cashfree_neft: "NEFT",
  imps: "IMPS", cashfree_imps: "IMPS",
  upi: "UPI", razorpayx_upi: "UPI",
  cash: "Cash",
  banktransfer: "Bank transfer", bank_transfer: "Bank transfer",
};

export function transferMethodLabel(value: unknown): TransferMethodLabel | null {
  return typeof value === "string" ? BY_VALUE[value.trim().toLowerCase()] ?? null : null;
}

/** First recognised value among the server fields, in priority order. */
export function transferMethodFrom(o: Record<string, unknown>, keys: string[] = ["transfer_method", "transfer_mode", "payout_method", "instant_rail"]): TransferMethodLabel | null {
  for (const k of keys) { const m = transferMethodLabel(o[k]); if (m) return m; }
  return null;
}
