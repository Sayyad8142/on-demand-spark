import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { WORKER_BOOKING_COLUMNS } from "@/lib/workerBookingColumns";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Calendar, Loader2, CheckCircle2, Clock, XCircle, MapPin, Star, IndianRupee, RefreshCw } from "lucide-react";
import WorkerRankCard from "@/components/WorkerRankCard";

import { DEMO_BOOKINGS } from "@/config/demoData";
import { formatBookingAddress, getUnitDisplay, BookingWithAddress } from "@/lib/address";
import { useWorkerPayouts } from "@/hooks/useWorkerPayouts";
import { computePayoutTotals, mapPayoutStatus } from "@/lib/payoutDisplay";
import { PayoutStatusBadge } from "@/components/payouts/PayoutStatusBadge";
import { usePayoutInfoV1 } from "@/hooks/usePayoutInfoV1";
import { codedPayoutDisplay, findPayoutForBooking, type PayoutInfoItem } from "@/lib/payoutInfoV1";
import { useQuery } from "@tanstack/react-query";
import { readBookingPayouts } from "@/lib/bookingPayoutRead";
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { fetchBookingRatings, RATING_TAG_LABELS, type RatingTag } from "@/lib/bookingRatings";

type Booking = BookingWithAddress & {
  payout_status?: string | null;
  payout_amount?: number | null;
  payout_paid_at?: string | null;
  payout_id?: string | null;
  rating?: number | null;
  rating_tags?: RatingTag[];
  /** true when the rating could not be loaded (never shown as "Not rated yet"). */
  rating_error?: boolean;
};

const PAGE_SIZE = 15;
const HISTORY_STATUSES = ['completed', 'cancelled'] as const;

export default function Bookings() {
  useWorkerLanguage();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isGuestMode = localStorage.getItem('guest_mode') === 'true';

  const [workerId, setWorkerId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [jobsCount, setJobsCount] = useState(0);
  // Today/week earnings use the same server records and IST rules as Earnings.
  const { payouts: workerPayouts } = useWorkerPayouts(isGuestMode ? null : workerId);
  const { data: payoutInfo } = usePayoutInfoV1(isGuestMode ? null : user?.id);
  const payoutTargets = useMemo(() => bookings.filter(b => b.status === "completed" && !findPayoutForBooking(payoutInfo?.items, b.id, b.payout_id)).map(b => ({ bookingId: b.id, payoutId: b.payout_id })), [bookings, payoutInfo]);
  const { data: olderPayouts } = useQuery({ queryKey: ["payout-booking-mappings", user?.id ?? "none", payoutTargets], queryFn: () => readBookingPayouts(payoutTargets), enabled: !!user && !isGuestMode && payoutTargets.length > 0, staleTime: 30_000, gcTime: 0, retry: 1 });
  const payoutTotals = useMemo(() => computePayoutTotals(workerPayouts), [workerPayouts]);
  const [guestSummary, setGuestSummary] = useState<{ today: number; week: number; jobs: number } | null>(null);
  const summary = guestSummary ?? { today: payoutTotals.today, week: payoutTotals.week, jobs: jobsCount };
  const [refreshKey, setRefreshKey] = useState(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const handleRefresh = useCallback(() => {
    setRefreshKey(prev => prev + 1);
    if (workerId) {
      setLoading(true);
      // The useEffect triggered by workerId/loadPage will re-run if we clear state
      setPage(0);
      setBookings([]);
      setHasMore(true);
      // Trigger a re-fetch by simulating a workerId change or just calling the logic
      // But simpler: just reload the page since it's a small app
    }
  }, [workerId]);



  useEffect(() => {
    const cancelled = () => { setRefreshKey(k => k + 1); };
    window.addEventListener("bookingCancellationConfirmed", cancelled);
    return () => window.removeEventListener("bookingCancellationConfirmed", cancelled);
  }, []);

  // Resolve worker id once
  useEffect(() => {
    if (isGuestMode) {
      setBookings(DEMO_BOOKINGS as any);
      setGuestSummary({ today: 0, week: 0, jobs: (DEMO_BOOKINGS as any).length });
      setHasMore(false);
      setLoading(false);
      return;
    }
    if (!user) return;
    (async () => {
      const { data: w1 } = await supabase.from('workers').select('id').eq('user_id', user.id).maybeSingle();
      if (w1) { setWorkerId(w1.id); return; }
      const { data: w2 } = await supabase.from('workers').select('id').eq('id', user.id).maybeSingle();
      setWorkerId(w2?.id ?? null);
      if (!w2) setLoading(false);
    })();
  }, [user, isGuestMode]);

  const loadPage = useCallback(async (wId: string, pageIdx: number) => {
    const from = pageIdx * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('bookings')
      .select(WORKER_BOOKING_COLUMNS)
      .eq('worker_id', wId)
      .in('status', HISTORY_STATUSES as unknown as string[])
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw error;
    const rows = data || [];
    const ids = rows.map(b => b.id);
    let enriched: Booking[] = rows as any;
    if (ids.length) {
      const [payoutsRes, ratingsRes] = await Promise.all([
        supabase.from('worker_payouts').select('id, booking_id, status, payout_amount, paid_at').in('booking_id', ids),
        fetchBookingRatings(wId, rows.filter(b => b.status === 'completed').map(b => b.id)).then(m => ({ map: m, ok: true }), () => ({ map: new Map(), ok: false })),
      ]);
      const payoutsMap = new Map(payoutsRes.data?.map(p => [p.booking_id, { id: p.id, status: p.status, amount: p.payout_amount, paidAt: p.paid_at }]) || []);
      const ratingsMap = ratingsRes.map;
      enriched = rows.map(b => ({
        ...b,
        payout_status: payoutsMap.get(b.id)?.status ?? null,
        payout_amount: payoutsMap.get(b.id)?.amount ?? null,
        payout_paid_at: payoutsMap.get(b.id)?.paidAt ?? null,
        payout_id: payoutsMap.get(b.id)?.id ?? null,
        rating: ratingsMap.get(b.id)?.rating ?? null,
        rating_tags: ratingsMap.get(b.id)?.tags ?? [],
        rating_error: b.status === 'completed' && !ratingsRes.ok,
      })) as any;
    }
    return enriched;
  }, []);

  // Initial page + summary in parallel
  useEffect(() => {
    if (!workerId) return;
    let cancelled = false;
    (async () => {
      try {
        const [firstPage, totalCountRes] = await Promise.all([
          loadPage(workerId, 0),
          supabase
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            .eq('worker_id', workerId)
            .eq('status', 'completed'),
        ]);

        if (cancelled) return;

        setJobsCount(totalCountRes.count ?? 0);
        setBookings(firstPage);
        setHasMore(firstPage.length === PAGE_SIZE);
        setPage(0);
      } catch (e) {
        console.error('Error fetching bookings:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [workerId, loadPage, refreshKey]);

  // Load more
  const loadMore = useCallback(async () => {
    if (!workerId || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const more = await loadPage(workerId, next);
      setBookings(prev => [...prev, ...more]);
      setPage(next);
      setHasMore(more.length === PAGE_SIZE);
    } catch (e) {
      console.error('Error loading more bookings:', e);
    } finally {
      setLoadingMore(false);
    }
  }, [workerId, page, hasMore, loadingMore, loadPage]);

  useEffect(() => {
    if (!workerId || isGuestMode) return;
    // Refresh feedback without resetting leaderboard/ranking or paginated booking history.
    let disposed = false;
    const refreshRatings = async () => {
      let ratings;
      try {
        ratings = await fetchBookingRatings(workerId, bookings.filter(b => b.status === 'completed').map(b => b.id));
      } catch {
        return; // keep what is already shown; a failed refresh never erases a rating
      }
      if (disposed) return;
      setBookings(previous => previous.map(b => b.status !== 'completed' ? b : ({
        ...b, rating: ratings.get(b.id)?.rating ?? null, rating_tags: ratings.get(b.id)?.tags ?? [], rating_error: false,
      })));
    };
    const visible = () => { if (document.visibilityState === 'visible') void refreshRatings(); };
    window.addEventListener('bookingCompleted', visible);
    window.addEventListener('online', visible);
    document.addEventListener('visibilitychange', visible);
    const timer = window.setInterval(visible, 30_000);
    let native: { remove: () => Promise<void> } | undefined;
    if (Capacitor.isNativePlatform()) void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void refreshRatings();
    }).then(h => { if (disposed) void h.remove(); else native = h; }).catch(() => undefined);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener('bookingCompleted', visible);
      window.removeEventListener('online', visible);
      document.removeEventListener('visibilitychange', visible);
      void native?.remove();
    };
  }, [workerId, isGuestMode, bookings.map(b => b.id).join(',')]);

  // Intersection observer for infinite scroll
  useEffect(() => {
    if (!sentinelRef.current || !hasMore) return;
    const el = sentinelRef.current;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) loadMore();
    }, { rootMargin: '200px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [loadMore, hasMore]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-secondary pb-24">
      <header className="bg-white/80 backdrop-blur-sm border-b sticky top-0 z-10 shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/home")}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-xl font-bold">{displayText("My Bookings")}</h1>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-6">
        <WorkerRankCard key={`rank-${refreshKey}`} />

        <div className="pt-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold">{displayText("Your Bookings")}</h2>
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-xs h-8 gap-1.5 text-muted-foreground"
              onClick={() => {
                setRefreshKey(k => k + 1);
                if (workerId) {
                  setLoading(true);
                  setPage(0);
                  setHasMore(true);
                  // The existing useEffect will re-run if we force it, 
                  // but for simplicity we can just trigger the load manually or rely on the query key if we used react-query
                  // Since we use raw useEffect, we'll just increment a state that the effect depends on
                }
              }}

            >
              <RefreshCw className="w-3 h-3" />
              {displayText("Refresh")}
            </Button>
          </div>




          {bookings.length === 0 ? (
            <div className="text-center py-12">
              <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="font-semibold mb-2">{displayText("No jobs yet")}</h3>
              <p className="text-sm text-muted-foreground">{displayText("Your completed jobs will appear here")}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {bookings.map(b => <BookingCard key={b.id} booking={b} payoutInfo={findPayoutForBooking(payoutInfo?.items, b.id, b.payout_id) ?? findPayoutForBooking(olderPayouts, b.id, b.payout_id)} />)}

              {/* Infinite scroll sentinel */}
              {hasMore && (
                <div ref={sentinelRef} className="flex items-center justify-center py-6">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              )}
              {!hasMore && bookings.length > PAGE_SIZE && (
                <p className="text-center text-xs text-muted-foreground py-4">{displayText("No more bookings")}</p>
              )}
            </div>
          )}
        </div>
      </main>

    </div>
  );
}

function SummaryCard({ label, value, accent }: { label: string; value: string; accent: string }) {
  useWorkerLanguage();
  return (
    <Card className="p-3 text-center border-0 shadow-md">
      <p className={`text-xl font-extrabold ${accent}`}>{value}</p>
      <p className="text-[11px] text-muted-foreground mt-0.5">{label}</p>
    </Card>
  );
}

function BookingCard({ booking, payoutInfo }: { booking: Booking; payoutInfo?: PayoutInfoItem }) {
  useWorkerLanguage();
  const isCompleted = booking.status === 'completed';
  const isCancelled = booking.status === 'cancelled';

  // Completed earnings are server records only, never recomputed from today's commission.
  const displayAmount = booking.payout_amount ?? null;

  const coded = payoutInfo ? codedPayoutDisplay(payoutInfo) : null;
  const payoutState = coded ? coded.state : booking.payout_status ? mapPayoutStatus(booking.payout_status, booking.payout_paid_at) : 'earned';

  const when = booking.scheduled_date
    ? new Date(booking.scheduled_date)
    : booking.created_at
      ? new Date(booking.created_at)
      : null;
  const dateStr = when ? when.toLocaleDateString(displayLocale(), { day: '2-digit', month: 'short', year: 'numeric' }) : '';
  const timeStr = when ? when.toLocaleTimeString(displayLocale(), { hour: '2-digit', minute: '2-digit', hour12: true }).replace('AM', displayText('AM')).replace('PM', displayText('PM')) : '';

  const rating = booking.rating ?? null;

  const theme = isCancelled
    ? {
        bar: 'bg-red-500',
        cardBg: 'bg-gradient-to-br from-red-50 to-rose-50 dark:from-red-950/40 dark:to-rose-950/30',
        border: 'border-red-200 dark:border-red-900',
        pillBg: 'bg-red-500',
        statusText: displayText("Cancelled"),
        StatusIcon: XCircle,
      }
    : {
        bar: 'bg-green-500',
        cardBg: 'bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/40 dark:to-emerald-950/30',
        border: 'border-green-200 dark:border-green-900',
        pillBg: 'bg-green-600',
        statusText: displayText("Completed"),
        StatusIcon: CheckCircle2,
      };

  const StatusIcon = theme.StatusIcon;

  return (
    <div className={`relative overflow-hidden rounded-2xl border shadow-sm ${theme.cardBg} ${theme.border}`}>
      <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${theme.bar}`} />

      <div className="p-4 pl-5">
        <div className="flex items-center justify-between mb-3">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-white text-xs font-bold ${theme.pillBg}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            {theme.statusText}
          </span>
          <div className="text-right">
            <p className="text-xs font-semibold text-foreground">{dateStr}</p>
            {timeStr && <p className="text-[11px] text-muted-foreground">{timeStr}</p>}
          </div>
        </div>

        <div className="flex items-start gap-2 mb-3">
          <MapPin className={`w-4 h-4 mt-0.5 shrink-0 ${isCancelled ? 'text-red-500' : 'text-green-600'}`} />
          <p className="text-sm font-bold text-foreground leading-snug">
            {getUnitDisplay(booking as any).label.replace(/^Flat\b/, displayText('Flat')).replace(/^Villa\b/, displayText('Villa'))}
          </p>
        </div>

        {isCompleted ? (
          <div className="flex items-end justify-between bg-white/60 dark:bg-black/20 rounded-xl px-3 py-2.5 mb-3">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">{displayText("You Earned")}</p>
              <p className="text-2xl font-extrabold text-green-700 flex items-center">
                <IndianRupee className="w-5 h-5" />
                {displayAmount != null ? displayAmount : '—'}
              </p>
            </div>
            <PayoutStatusBadge state={payoutState} label={coded?.label} />
          </div>
        ) : null}
        {isCompleted && coded && (coded.status !== "paid" || payoutInfo?.historical) ? (
          <p className="-mt-2 mb-3 text-xs text-muted-foreground" data-testid="booking-payout-hint">{displayText(coded.hint)}{payoutInfo?.scheduledAt && coded.status === "scheduled" ? ` · ${new Date(payoutInfo.scheduledAt).toLocaleString(displayLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST` : ""}</p>
        ) : null}
        {isCompleted && payoutInfo && <div className="mb-3 space-y-1 text-xs text-muted-foreground">
          <p>{displayText(payoutInfo.payoutType === "daily_batch" || payoutInfo.payoutType === "daily" ? "Daily payout" : payoutInfo.payoutType === "instant" ? "Instant payout" : "Legacy payout")}</p>
          {payoutInfo.transferMethod && <p>{displayText(payoutInfo.transferMethodRequested ? "Requested transfer method" : "Transfer method")}: {displayText(payoutInfo.transferMethod)}</p>}
          {payoutInfo.reference && <p className="break-all">{displayText("Reference No.")} {payoutInfo.reference}</p>}
          {coded?.state === "paid" && payoutInfo.paidAt && <p>{displayText("Payment date")}: {new Date(payoutInfo.paidAt).toLocaleString(displayLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST</p>}
          {coded?.status === "retry_scheduled" && payoutInfo.nextRetryAt && <p>{displayText("Next retry")}: {new Date(payoutInfo.nextRetryAt).toLocaleString(displayLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST</p>}
        </div>}
        {!isCompleted && (
          <div className="bg-white/60 dark:bg-black/20 rounded-xl px-3 py-2.5 mb-3">
            <p className="text-sm font-semibold text-red-700">{displayText("Booking was cancelled")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{displayText("No earnings for this job")}</p>
          </div>
        )}

        {isCompleted && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">{displayText("Customer Rating")}</span>
            {rating != null && rating > 0 ? (
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map(n => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${n <= Math.round(rating) ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`}
                  />
                ))}
                <span className="ml-1 text-sm font-bold text-foreground">{rating.toFixed(1)}</span>
              </div>
            ) : booking.rating_error ? (
              <span className="text-xs text-muted-foreground italic">{displayText("Rating could not load")}</span>
            ) : (
              <span className="text-xs text-muted-foreground italic">{displayText("Not rated yet")}</span>
            )}
          </div>
        )}
        {isCompleted && rating != null && rating > 0 && (booking.rating_tags?.length ?? 0) > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5 mt-2">
            {booking.rating_tags!.map(tag => (
              <span key={tag} className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                {displayText(RATING_TAG_LABELS[tag])}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
