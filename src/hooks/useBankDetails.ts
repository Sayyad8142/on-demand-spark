import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { readMyBankDetails, type BankDetails } from "@/lib/bankSelfService";
import { readMyPayoutV2Status } from "@/lib/payoutV2Status";
import { payoutHoldDisplay } from "@/lib/payoutHoldDisplay";
import { displayRead, DISPLAY_READ_OPTIONS } from "@/lib/displayRead";

/** Worker's own bank status from Admin; refreshed whenever a screen using it opens. Display only. */
export function useBankDetails(accountId: string | null | undefined, watchPending = false) {
  const client = useQueryClient();
  const query = useQuery<BankDetails | null>({
    queryKey: ["my-bank-details", accountId ?? "none"],
    queryFn: async () => {
      const [bank, payout] = await Promise.all([displayRead(() => readMyBankDetails(), accountId), client.fetchQuery({
        queryKey: ["payout-v2-status", accountId ?? "none"], queryFn: () => displayRead(() => readMyPayoutV2Status(), accountId),
        staleTime: 0, gcTime: 300_000, ...DISPLAY_READ_OPTIONS,
      })]);
      return bank ? { ...bank, payoutEligible: payout?.bankEligible === true,
        ...(payoutHoldDisplay(payout?.holdReason).bankCorrection ? { setup: "correction" as const, failureReason: payout?.holdReason ?? null } : {}),
      } : null;
    },
    enabled: !!accountId,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    // Re-check pending Cashfree eligibility without inventing registration or verification.
    ...DISPLAY_READ_OPTIONS, refetchIntervalInBackground: false,
    refetchInterval: (q) => (watchPending && q.state.data && q.state.data.setup !== "none" && q.state.data.setup !== "correction" && !q.state.data.payoutEligible ? 60_000 : false),
  });
  const { refetch } = query;
  useEffect(() => {
    if (!accountId || !Capacitor.isNativePlatform()) return;
    let disposed = false;
    let remove: (() => void) | undefined;
    void App.addListener("appStateChange", ({ isActive }) => { if (isActive && !disposed && navigator.onLine !== false) void refetch({ cancelRefetch: false }); }).then((listener) => {
      if (disposed) void listener.remove();
      else remove = () => { void listener.remove(); };
    });
    return () => { disposed = true; remove?.(); };
  }, [accountId, refetch]);
  return { bank: query.data ?? null, loading: query.isLoading, unavailable: query.isError, refetch: query.refetch };
}