import { useQuery } from "@tanstack/react-query";
import { PAYOUT_INFO_V1_KEY, readMyPayoutInfoV1 } from "@/lib/payoutInfoV1";

/** Shared get_my_payout_info_v1 read; same key as Earnings so screens reuse one cached call. */
export const usePayoutInfoV1 = (accountId: string | null | undefined) =>
  useQuery({ queryKey: [PAYOUT_INFO_V1_KEY, accountId ?? "none"], queryFn: () => readMyPayoutInfoV1(), enabled: !!accountId, staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 });
