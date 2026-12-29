import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Clock, IndianRupee } from "lucide-react";
import { format, parseISO, isToday, isTomorrow } from "date-fns";
import { boundedRead } from "@/lib/requestTimeout";
import { captureStartupScope, STARTUP_RECOVERY } from "@/lib/startupSession";
import { BOOKING_DISPLAY_REFRESH } from "@/lib/activeBookingSelection";
import { startReadLoop } from '@/lib/readLoop';

type UpcomingBooking = {
  booking_id: string;
  community: string;
  service_type: string;
  scheduled_date: string | null;
  scheduled_time: string | null;
  price_inr: number | null;
  payout_amount: number | null;
  status: string;
};

interface UpcomingBookingsBarProps {
  limit?: number;
  userId?: string;
  excludeBookingId?: string;
}


export function UpcomingBookingsBar({ limit = 10, userId, excludeBookingId }: UpcomingBookingsBarProps) {
  useWorkerLanguage();
  const [bookings, setBookings] = useState<UpcomingBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [owner, setOwner] = useState<string | undefined>();

  // Resume fires both "visible" and "focus": the second signal uses the read already running.
  // A live booking change that arrives during a read is never dropped: it runs one more read afterwards.
  const busy = useRef(false);
  const again = useRef(false);
  const lifetime = useRef(0);
  const fetchUpcoming = useCallback(async (queueIfBusy = false) => {
    if (busy.current) { if (queueIfBusy) again.current = true; return; }
    const held = lifetime.current;
    const scope = captureStartupScope(userId);
    const current = () => held === lifetime.current && scope.current();
    busy.current = true;
    try {
      const { data, error } = await boundedRead(signal => supabase.rpc(
        "get_worker_upcoming_scheduled_bookings",
        { p_limit: limit }
      ).abortSignal(signal));
      if (!current()) return;
      if (error || !Array.isArray(data)) throw new Error('Upcoming work unavailable');
      setBookings(data as UpcomingBooking[]); setOwner(userId); setUnavailable(false);
      return true;
    } catch { if (current()) setUnavailable(true); return false; /* keeps the last known list */ }
    finally {
      if (current()) {
        busy.current = false;
        setLoading(false);
        if (again.current) { again.current = false; void fetchUpcoming(); }
      }
    }
  }, [limit, userId]);

  useEffect(() => {
    lifetime.current += 1; busy.current = false; again.current = false;
    setBookings([]); setLoading(true); setUnavailable(false);
    if (navigator.onLine === false) { setLoading(false); setUnavailable(true); }
    // Display-only: preserve 30-second healthy cadence, suspend native background reads and back off outages.
    const stop = startReadLoop({ read: () => fetchUpcoming(), intervalMs: 30_000, events: ['focus'], maxFailures: 3 });

    // Reuse the active-job listener instead of adding a second bookings subscription.
    const changed = (event: Event) => {
      if (navigator.onLine !== false && document.visibilityState !== 'hidden' && (event as CustomEvent<{ userId?: string }>).detail?.userId === userId) void fetchUpcoming(true);
    };
    window.addEventListener(BOOKING_DISPLAY_REFRESH, changed);
    window.addEventListener(STARTUP_RECOVERY, changed);

    return () => {
      lifetime.current += 1;
      stop();
      window.removeEventListener(BOOKING_DISPLAY_REFRESH, changed);
      window.removeEventListener(STARTUP_RECOVERY, changed);
    };
  }, [fetchUpcoming, userId]);

  const visibleBookings = (owner === userId ? bookings : []).filter(b => b.booking_id !== excludeBookingId && !['completed', 'cancelled'].includes(b.status));
  if (unavailable && visibleBookings.length === 0) return <div role="alert"><p>{displayText('Could not reach Didi Now. Please try again.')}</p><button onClick={()=>void fetchUpcoming()}>{displayText('Try again')}</button></div>;
  if (loading || visibleBookings.length === 0) return null;

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "";
    const date = parseISO(dateStr);
    if (isToday(date)) return "Today";
    if (isTomorrow(date)) return "Tomorrow";
    return format(date, "dd MMM");
  };

  const formatTime = (timeStr: string | null) => {
    if (!timeStr) return "";
    const [hours, minutes] = timeStr.split(":");
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? "PM" : "AM";
    const hour12 = hour % 12 || 12;
    return `${hour12}:${minutes} ${ampm}`;
  };

  return (
    <section
      aria-label={displayText("Upcoming scheduled bookings")}
      className="fixed left-0 right-0 z-40 border-t border-border bg-background/95 shadow-lg backdrop-blur-sm"
      style={{ 
        bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))'
      }}
    >
      <div className="mx-auto max-w-md px-3 py-2.5">
        {unavailable&&<p role="alert">{displayText('Could not refresh. Showing last confirmed information.')}</p>}
        <div
          className="flex gap-2.5 overflow-x-auto pb-1 -mx-1 px-1" 
          style={{ 
            scrollbarWidth: 'none', 
            msOverflowStyle: 'none',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          {visibleBookings.map((booking) => {
            const price = booking.price_inr ?? booking.payout_amount;
            const dateStr = formatDate(booking.scheduled_date);
            const isUrgent = dateStr === "Today";

            return (
              <div
                key={booking.booking_id}
                className={`flex-shrink-0 bg-card border rounded-lg px-3 py-2 shadow-sm flex items-center gap-3 ${
                  isUrgent 
                    ? "border-primary/50 bg-primary/5" 
                    : "border-border"
                }`}
              >
                {/* Date & Time */}
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-bold ${isUrgent ? "text-primary" : "text-foreground"}`}>
                    {dateStr}
                  </span>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    <span className="text-xs font-medium">
                      {formatTime(booking.scheduled_time)}
                    </span>
                  </div>
                </div>

                {/* Price */}
                {price !== null && price !== undefined && (
                  <div className="flex items-center gap-0.5 text-green-600 font-bold text-sm">
                    <IndianRupee className="h-3.5 w-3.5" />
                    <span>{price}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
