/**
 * Which payout card to show — display only, from Admin's payout mode and successful
 * instant counter. The first N (server limit) instant payouts apply to every worker,
 * Cashfree bank and RazorpayX UPI alike; daily consolidation starts only after them.
 */
export type PayoutProvider = "cashfree" | "razorpayx" | "none";
export interface PhaseInput { mode: string; successful: number; limit: number; remaining: number; bankReady: boolean; hasUpi: boolean }
export interface PayoutPhase { phase: "instant" | "daily"; provider: PayoutProvider; successful: number; limit: number; remaining: number }

export function payoutPhase(i: PhaseInput): PayoutPhase {
  const provider: PayoutProvider = i.bankReady ? "cashfree" : i.hasUpi ? "razorpayx" : "none";
  const exhausted = i.remaining <= 0 && i.successful >= i.limit;
  const phase = i.mode === "daily" || exhausted ? "daily" : "instant";
  return { phase, provider, successful: i.successful, limit: i.limit, remaining: Math.max(0, i.remaining) };
}

export const PROVIDER_TEXT: Record<PayoutProvider, string> = {
  cashfree: "Bank account (Cashfree)",
  razorpayx: "UPI ID (RazorpayX)",
  none: "No supported payout method",
};
