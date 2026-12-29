import { canShowPayoutSchedule, readMyPayoutV2Status } from "@/lib/payoutV2Status";
import { useEffect, useState } from "react";
import { focusManager, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { createHybridPayoutClient, historyToConsolidated, type PayoutHistoryItem } from "@/lib/hybridPayoutApi";
import { ConsolidatedPayoutItem } from "./HybridPayoutCards";
import { PAYOUT_INFO_V1_KEY, readMyPayoutInfoV1, type PayoutInfoItem } from "@/lib/payoutInfoV1";
import type { ConsolidatedPayoutView } from "@/lib/hybridPayout";
import { refreshPayoutReads } from "@/lib/payoutRefresh";
import { displayRead, DISPLAY_READ_OPTIONS } from "@/lib/displayRead";
import { ownWorkerId } from "@/lib/ownWorker";
import { captureStartupScope } from "@/lib/startupSession";

// Only history/detail are activated. The allocation-based summary remains OFF.
const api = createHybridPayoutClient(undefined, true);
export function PayoutHistorySection({ accountId }: { accountId: string }) {
  useWorkerLanguage();
  const client = useQueryClient();
  const { data: v2, isError: statusUnavailable } = useQuery({ queryKey: ["payout-v2-status", accountId], queryFn: () => displayRead(() => readMyPayoutV2Status(), accountId), staleTime: 30_000, gcTime: 300_000, ...DISPLAY_READ_OPTIONS });
  const scheduleAllowed = !statusUnavailable && canShowPayoutSchedule(v2);
  const key = ["imps-payout-history", accountId];
  // Both sources are supplemental: older transfers may not appear in structured history.
  const info = useQuery({ queryKey: [PAYOUT_INFO_V1_KEY, accountId], queryFn: () => displayRead(() => readMyPayoutInfoV1(), accountId), staleTime: 30_000, ...DISPLAY_READ_OPTIONS });
  const history = useInfiniteQuery({
    queryKey: key,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => displayRead(() => api.getHistory(pageParam, 50), accountId),
    getNextPageParam: (last, pages, lastCursor, cursors) =>
      last.nextCursor && last.nextCursor !== lastCursor && !cursors.includes(last.nextCursor) ? last.nextCursor : undefined,
    staleTime: 30_000,
    gcTime: 300_000,
    ...DISPLAY_READ_OPTIONS,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  useEffect(() => {
    let disposed = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    const scope = captureStartupScope(accountId);
    let lastResume = -Infinity;
    const refresh = () => {
      if (disposed || !scope.current()) return;
      if (!focusManager.isFocused() || document.visibilityState === 'hidden' || navigator.onLine === false) {
        void client.invalidateQueries({ queryKey: ['imps-payout-history', accountId], refetchType: 'none' });
        return;
      }
      void refreshPayoutReads(client);
    };
    const resume = () => { if (document.visibilityState === "hidden" || navigator.onLine === false || Date.now() - lastResume < 1000) return; lastResume = Date.now(); refresh(); };
    const visible = () => { if (document.visibilityState === "visible") resume(); };
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", visible);
    const unsubscribeFocus = focusManager.subscribe(isFocused => { if (isFocused) resume(); });
    void ownWorkerId(accountId).then(workerId => {
      if (disposed || !scope.current() || !workerId) return;
      channel = supabase.channel(`payout-history-${accountId}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "worker_payouts", filter: `worker_id=eq.${workerId}` }, refresh)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "worker_payouts", filter: `worker_id=eq.${workerId}` }, refresh).subscribe();
    }).catch(() => { /* Focus/reconnect/manual refresh still work if identity is unavailable. */ });
    return () => { disposed = true; unsubscribeFocus(); window.removeEventListener("focus", resume); window.removeEventListener("online", resume); document.removeEventListener("visibilitychange", visible); if (channel) void supabase.removeChannel(channel); };
  }, [accountId, client]);
  const rows = history.data?.pages.flatMap(page => page.items) ?? [];
  const unique = rows.filter((row, index) => rows.findIndex(other => other.payoutId === row.payoutId) === index);
  return <section id="payout-history" className="space-y-3 scroll-mt-20">
    <div className="flex items-center justify-between"><h2 className="font-semibold">{displayText("Payout history")}</h2><Button size="icon" variant="ghost" aria-label={displayText("Refresh")} title={displayText("Refresh")} disabled={info.isFetching || history.isFetching} onClick={() => void refreshPayoutReads(client)}><RefreshCw className="h-4 w-4" /></Button></div>
    {info.data && info.data.items.map(item => <InfoEntry key={item.payoutId} accountId={accountId} item={item} scheduleAllowed={scheduleAllowed} />)}
    {info.isPending && <p className="text-sm text-muted-foreground">{displayText("Loading...")}</p>}
    {info.isError && history.isPending && <p className="text-sm text-muted-foreground">{displayText("Loading...")}</p>}
    {(info.isError || history.isError || statusUnavailable) && <p role="alert" className="text-sm text-destructive">{displayText(info.data || history.data ? 'Could not refresh. Showing last confirmed information.' : "Couldn't load your payouts. Please try again.")}</p>}
    {unique.filter(item => !info.data?.items.some(i => i.payoutId === item.payoutId)).map(item => <HistoryEntry key={item.payoutId} accountId={accountId} item={item} scheduleAllowed={scheduleAllowed} />)}
    {history.hasNextPage && <Button variant="outline" className="w-full" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>{displayText("Show more")}</Button>}
  </section>;
}

function HistoryEntry({ item, accountId, scheduleAllowed }: { item: PayoutHistoryItem; accountId: string; scheduleAllowed: boolean }) {
  const [opened, setOpened] = useState(false);
  const detail = useQuery({ queryKey: ["imps-payout-detail", accountId, item.payoutId], queryFn: () => displayRead(() => api.getDetail(item.payoutId), accountId), enabled: opened, staleTime: 30_000, gcTime: 300_000, ...DISPLAY_READ_OPTIONS });
  return <ConsolidatedPayoutItem scheduleAllowed={scheduleAllowed} payout={historyToConsolidated(item, detail.data)} onOpen={() => setOpened(true)} detailLoading={opened && detail.isPending} detailError={detail.isError} onRetry={() => void detail.refetch()} />;
}

function infoToView(i: PayoutInfoItem): ConsolidatedPayoutView {
  return {
    id: i.payoutId, kind: i.payoutType === "daily_batch" || i.payoutType === "daily" ? "daily" : i.payoutType === "instant" ? "instant" : i.payoutType === "manual" ? "manual" : "legacy",
    provider: i.provider, bankReference: i.bankReference,
    amount: i.amountInr, status: i.rawStatus, paidAt: i.paidAt, createdAt: i.createdAt, reference: i.reference,
    failureReason: null, bookingCount: i.bookingCount, bookings: [],
    statusCode: i.statusCode, reasonCode: i.reasonCode, scheduledAt: i.scheduledAt,
    destination: i.destination, destinationRecorded: i.destinationRecorded, historical: i.historical,
    transferMethod: i.transferMethod, transferMethodRequested: i.transferMethodRequested,
    nextRetryAt: i.nextRetryAt,
  };
}

function InfoEntry({ item, accountId, scheduleAllowed }: { item: PayoutInfoItem; accountId: string; scheduleAllowed: boolean }) {
  const [opened, setOpened] = useState(false);
  const detail = useQuery({ queryKey: ["imps-payout-detail", accountId, item.payoutId], queryFn: () => displayRead(() => api.getDetail(item.payoutId), accountId), enabled: opened, staleTime: 30_000, gcTime: 300_000, ...DISPLAY_READ_OPTIONS });
  const view = infoToView(item);
  if (detail.data) view.bookings = detail.data.bookings.map(b => ({ bookingId: b.bookingId, amount: b.earningInr, completedAt: b.completedAt }));
  return <ConsolidatedPayoutItem scheduleAllowed={scheduleAllowed} payout={view} onOpen={() => setOpened(true)} detailLoading={opened && detail.isPending} detailError={detail.isError} onRetry={() => void detail.refetch()} />;
}
