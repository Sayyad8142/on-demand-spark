/** Display the server's mode and provider, never derive eligibility from counters/bank saves. */
import type { BankPayoutProvider } from "@/lib/payoutProvider";
export type PayoutProvider = BankPayoutProvider | "none";
export interface PhaseInput { mode: string; successful: number; limit: number; remaining: number; bankReady: boolean; provider?: BankPayoutProvider | null }
export interface PayoutPhase { phase: "instant" | "daily" | "held"; provider: PayoutProvider; successful: number; limit: number; remaining: number }
export function payoutPhase(i: PhaseInput): PayoutPhase {
  const provider = i.bankReady && i.provider ? i.provider : "none";
  const phase = i.mode === "instant" || i.mode === "daily" ? i.mode : "held";
  return { phase, provider, successful: i.successful, limit: i.limit, remaining: i.remaining };
}
export const PROVIDER_TEXT: Record<PayoutProvider, string> = {
  cashfree: "Bank account (Cashfree)", razorpayx: "Bank account (RazorpayX)", none: "Payout status being checked",
};
