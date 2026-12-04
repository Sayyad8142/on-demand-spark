/**
 * Which payout card to show — display only, from Admin's payout mode and
 * successful/reserved IMPS counters. The first N successful Cashfree IMPS
 * payouts are instant for every worker; daily consolidation starts after them.
 */
export type PayoutProvider = "cashfree" | "none";
export interface PhaseInput { mode: string; successful: number; limit: number; remaining: number; bankReady: boolean }
export interface PayoutPhase { phase: "instant" | "daily"; provider: PayoutProvider; successful: number; limit: number; remaining: number }

export function payoutPhase(i: PhaseInput): PayoutPhase {
  const provider: PayoutProvider = i.bankReady ? "cashfree" : "none";
  const exhausted = i.remaining <= 0 && i.successful >= i.limit;
  const phase = i.mode === "daily" || exhausted ? "daily" : "instant";
  return { phase, provider, successful: i.successful, limit: i.limit, remaining: Math.max(0, i.remaining) };
}

export const PROVIDER_TEXT: Record<PayoutProvider, string> = {
  cashfree: "Bank account (Cashfree)",
  none: "Bank account required",
};
