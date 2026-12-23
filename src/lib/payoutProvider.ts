/** Presentation only. Names come from a server rail/provider, never saved bank details. */
export type BankPayoutProvider = "cashfree" | "razorpayx";
export function bankProviderFrom(value: unknown): BankPayoutProvider | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (["cashfree", "cashfree_neft", "cashfree_imps"].includes(v)) return "cashfree";
  if (["razorpayx", "razorpayx_imps"].includes(v)) return "razorpayx";
  return null;
}
export function payoutProviderText(value: unknown): string | null {
  const provider = bankProviderFrom(value);
  return provider === "cashfree" ? "Cashfree" : provider === "razorpayx" ? "RazorpayX" : null;
}