import type { QueryClient } from "@tanstack/react-query";

/** Account-keyed read caches only; never executes a financial operation. */
export const PAYOUT_READ_KEYS = ["bank-verification-readiness", "worker-earned-totals", "imps-payout-history", "imps-payout-detail", "imps-earnings", "payout-programme-summary", "payout-v2-status", "my-bank-details", "payout-info-v1", "payout-readiness", "payout-booking-mappings", "payout-onboarding-config"] as const;
export const refreshPayoutReads = (client: QueryClient) =>
  Promise.all(PAYOUT_READ_KEYS.map(key => client.invalidateQueries({ queryKey: [key] })));