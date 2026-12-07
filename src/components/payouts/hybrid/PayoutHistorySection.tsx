import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { createHybridPayoutClient, historyToConsolidated, type PayoutHistoryItem } from "@/lib/hybridPayoutApi";
import { ConsolidatedPayoutItem } from "./HybridPayoutCards";
import { PAYOUT_INFO_V1_KEY, readMyPayoutInfoV1, type PayoutInfoItem } from "@/lib/payoutInfoV1";
import type { ConsolidatedPayoutView } from "@/lib/hybridPayout";

// Only history/detail are activated. The allocation-based summary remains OFF.
const api = createHybridPayoutClient(undefined, true);
export function PayoutHistorySection({ accountId }: { accountId: string }) {
  useWorkerLanguage();
  const client = useQueryClient();
  const key = ["imps-payout-history", accountId];
  // New structured RPC first; the older history RPC runs only if it is unavailable.
  const info = useQuery({ queryKey: [PAYOUT_INFO_V1_KEY, accountId], queryFn: () => readMyPayoutInfoV1(), staleTime: 0, retry: 1 });
  const history = useInfiniteQuery({
    queryKey: key,
    enabled: info.isError,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.getHistory(pageParam),
    getNextPageParam: (last, pages, lastCursor, cursors) =>
      last.nextCursor && last.nextCursor !== lastCursor && !cursors.includes(last.nextCursor) ? last.nextCursor : undefined,
    staleTime: 0,
    gcTime: 0,
  });
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: [PAYOUT_INFO_V1_KEY, accountId] }); void client.invalidateQueries({ queryKey: ["imps-payout-history", accountId] }); void client.invalidateQueries({ queryKey: ["imps-payout-detail", accountId] }); };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", visible);
    const channel = supabase.channel(`payout-history-${accountId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "worker_payouts" }, refresh).subscribe();
    return () => { window.removeEventListener("focus", refresh); window.removeEventListener("online", refresh); document.removeEventListener("visibilitychange", visible); void supabase.removeChannel(channel); };
  }, [accountId, client]);
  const rows = history.data?.pages.flatMap(page => page.items) ?? [];
  const unique = rows.filter((row, index) => rows.findIndex(other => other.payoutId === row.payoutId) === index);
  return <section id="payout-history" className="space-y-3 scroll-mt-20">
    <div className="flex items-center justify-between"><h2 className="font-semibold">{displayText("Payout history")}</h2><Button size="icon" variant="ghost" aria-label={displayText("Refresh")} title={displayText("Refresh")} disabled={info.isFetching || history.isFetching} onClick={() => { void info.refetch(); if (info.isError) void history.refetch(); }}><RefreshCw className="h-4 w-4" /></Button></div>
    {info.data && info.data.items.map(item => <InfoEntry key={item.payoutId} accountId={accountId} item={item} />)}
    {info.isPending && <p className="text-sm text-muted-foreground">{displayText("Loading...")}</p>}
    {info.isError && history.isPending && <p className="text-sm text-muted-foreground">{displayText("Loading...")}</p>}
    {info.isError && history.isError && <p role="alert" className="text-sm text-destructive">{displayText("Couldn't load your payouts. Please try again.")}</p>}
    {info.isError && unique.map(item => <HistoryEntry key={item.payoutId} accountId={accountId} item={item} />)}
    {info.isError && history.hasNextPage && <Button variant="outline" className="w-full" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>{displayText("Show more")}</Button>}
  </section>;
}

function HistoryEntry({ item, accountId }: { item: PayoutHistoryItem; accountId: string }) {
  const [opened, setOpened] = useState(false);
  const detail = useQuery({ queryKey: ["imps-payout-detail", accountId, item.payoutId], queryFn: () => api.getDetail(item.payoutId), enabled: opened, staleTime: 0, gcTime: 0 });
  return <ConsolidatedPayoutItem payout={historyToConsolidated(item, detail.data)} onOpen={() => setOpened(true)} detailLoading={opened && detail.isPending} detailError={detail.isError} onRetry={() => void detail.refetch()} />;
}

function infoToView(i: PayoutInfoItem): ConsolidatedPayoutView {
  return {
    id: i.payoutId, kind: i.payoutType === "daily_batch" || i.payoutType === "daily" ? "daily" : i.payoutType === "instant" ? "instant" : i.payoutType === "manual" ? "manual" : "legacy",
    amount: i.amountInr, status: i.rawStatus, paidAt: i.paidAt, createdAt: i.createdAt, reference: i.reference,
    failureReason: null, bookingCount: i.bookingCount, bookings: [],
    statusCode: i.statusCode, reasonCode: i.reasonCode, scheduledAt: i.scheduledAt,
    destination: i.destination, destinationRecorded: i.destinationRecorded, historical: i.historical,
    transferMethod: i.transferMethod, transferMethodRequested: i.transferMethodRequested,
    nextRetryAt: i.nextRetryAt,
  };
}

function InfoEntry({ item, accountId }: { item: PayoutInfoItem; accountId: string }) {
  const [opened, setOpened] = useState(false);
  const detail = useQuery({ queryKey: ["imps-payout-detail", accountId, item.payoutId], queryFn: () => api.getDetail(item.payoutId), enabled: opened, staleTime: 0, gcTime: 0 });
  const view = infoToView(item);
  if (detail.data) view.bookings = detail.data.bookings.map(b => ({ bookingId: b.bookingId, amount: b.earningInr, completedAt: b.completedAt }));
  return <ConsolidatedPayoutItem payout={view} onOpen={() => setOpened(true)} detailLoading={opened && detail.isPending} detailError={detail.isError} onRetry={() => void detail.refetch()} />;
}
