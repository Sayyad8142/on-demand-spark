/**
 * Display-only transfer method label from the Admin backend's own fields.
 * The app never chooses, guesses or overrides a transfer method: an explicit
 * server field wins, then the server rail; anything unknown shows nothing.
 */
export type TransferMethodLabel = "NEFT" | "IMPS" | "UPI" | "RTGS" | "Cash" | "Bank transfer";

const BY_VALUE: Record<string, TransferMethodLabel> = {
  neft: "NEFT", cashfree_neft: "NEFT",
  imps: "IMPS", cashfree_imps: "IMPS", razorpayx_imps: "IMPS",
  upi: "UPI", razorpayx_upi: "UPI",
  rtgs: "RTGS",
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

/**
 * Revision 4 per-payout method: `transfer_method_source` says what the method is.
 * provider_confirmed → actual; requested → labelled as requested; recorded_cash → Cash;
 * null → nothing. Older replies without the source field keep the earlier field order.
 * Never falls back to the programme-wide setting.
 */
export function payoutItemTransferMethod(o: Record<string, unknown>): { method: TransferMethodLabel | null; requested: boolean } {
  if ("transfer_method_source" in o) {
    const src = o.transfer_method_source;
    if (src === "provider_confirmed") return { method: transferMethodFrom(o, ["actual_transfer_method", "transfer_method"]), requested: false };
    if (src === "requested") { const m = transferMethodFrom(o, ["requested_transfer_method", "transfer_method"]); return { method: m, requested: !!m }; }
    if (src === "recorded_cash") return { method: "Cash", requested: false };
    return { method: null, requested: false };
  }
  const actual = transferMethodFrom(o, ["actual_transfer_method", "transfer_method", "transfer_mode", "payout_method"]);
  if (actual) return { method: actual, requested: false };
  const req = transferMethodFrom(o, ["requested_transfer_method"]);
  return { method: req, requested: !!req };
}
