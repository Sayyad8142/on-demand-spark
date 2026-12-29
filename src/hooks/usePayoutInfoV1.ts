import { useQuery } from "@tanstack/react-query";
import { PAYOUT_INFO_V1_KEY, readMyPayoutInfoV1 } from "@/lib/payoutInfoV1";
import { displayRead, DISPLAY_READ_OPTIONS } from "@/lib/displayRead";

/** Shared get_my_payout_info_v1 read; same key as Earnings so screens reuse one cached call. */
export const usePayoutInfoV1 = (accountId: string | null | undefined) =>
  useQuery({ queryKey: [PAYOUT_INFO_V1_KEY, accountId ?? "none"], queryFn: () => displayRead(() => readMyPayoutInfoV1(), accountId), enabled: !!accountId, staleTime: 30_000, refetchOnWindowFocus: true, ...DISPLAY_READ_OPTIONS });
