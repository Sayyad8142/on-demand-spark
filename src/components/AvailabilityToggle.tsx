import { readOwnWorkerStatus } from "@/lib/ownWorker";
import { canTurnOn } from "@/lib/availabilityGate";
import { ToastAction } from "@/components/ui/toast";
import { buildAvailabilityRequest } from "@/lib/availabilityRequest";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useCallback, useEffect, useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "react-i18next";
import { startReadLoop } from '@/lib/readLoop';
import { boundedRead } from '@/lib/requestTimeout';
import { Loader2 } from "lucide-react";
import { BANK_VERIFICATION_REQUIRED_MESSAGE, BANK_VERIFICATION_REQUIRED_TITLE, isBankVerificationRequired } from "@/lib/bankWorkGate";
import { AVAILABILITY_VIEW_TEXT, availabilityView } from "@/lib/homeSummary";
import { approvalState, workerApproved, APPROVAL_WAIT_MESSAGE, APPROVAL_REJECTED_MESSAGE, APPROVAL_GRANTED_MESSAGE, type ApprovalState } from "@/lib/workerApproval";

interface AvailabilityToggleProps {
  workerId: string;
  className?: string;
  payoutReady?: boolean;
  onPayoutRequired?: () => void;
  pushHealthy?: boolean;
  onPushUnhealthy?: () => void;
  onboardingComplete?: boolean;
  onOnboardingIncomplete?: () => void;
  hasAvailabilitySlots?: boolean;
  onNoSlots?: () => void;
  /** Extra display-only gates (e.g. payout) that stop offers even when ON. */
  bookingReady?: boolean;
}

const REFRESH_INTERVAL_MS = 2 * 60 * 1000; // heartbeat cadence

export function AvailabilityToggle({
  workerId,
  className,
  payoutReady = true,
  onPayoutRequired,
  pushHealthy = true,
  onPushUnhealthy,
  onboardingComplete = true,
  onOnboardingIncomplete,
  hasAvailabilitySlots = true,
  onNoSlots,
  bookingReady = true,
}: AvailabilityToggleProps) {
  useWorkerLanguage();
  const [isAvailable, setIsAvailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  // Unknown until the shared backend answers; locked by default.
  const [approval, setApproval] = useState<ApprovalState>("pending");
  const [pressed, setPressed] = useState(false);
  const [statusUnavailable, setStatusUnavailable] = useState(false);
  const [statusOwner, setStatusOwner] = useState<string | null>(null);
  const observed = useRef<Record<string, unknown> | null>(null);
  const toggleFlight = useRef(false);
  const [networkOnline, setNetworkOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const { toast } = useToast();
  const { t } = useTranslation();
  const toastRef = useRef(toast);
  const tRef = useRef(t);
  toastRef.current = toast;
  tRef.current = t;

  const loadAvailability = useCallback(async (opts: { silent?: boolean } = {}, current: () => boolean = () => true) => {
    try {
      // Shared with the other start-up/resume readers of the same row; the tap-time checks below stay separate.
      const { data, error } = await readOwnWorkerStatus(workerId);
      if (error || !data) throw error ?? new Error("Worker status unavailable");
      if (!current()) return;
      observed.current = data;
      setStatusOwner(workerId); setStatusUnavailable(false);
      const nextApproval = approvalState(data);
      setApproval((prev) => {
        if (opts.silent && prev === "pending" && nextApproval === "approved") {
          toastRef.current({ title: displayText(APPROVAL_GRANTED_MESSAGE) });
        }
        return nextApproval;
      });
      setIsAvailable((prev) => {
        const next = data?.is_available || false;
        // Notify worker if backend flipped ON automatically (e.g. after 48h auto-enable).
        if (opts.silent && !prev && next) {
          toastRef.current({
            title: tRef.current("home.nowAvailable"),
            description: tRef.current("home.willReceiveAlerts"),
          });
        }
        return next;
      });
    } catch (error) {
      if (current()) setStatusUnavailable(true);
      if (!opts.silent) console.error("Error loading availability:", error);
      return false;
    } finally {
      if (current()) setInitialLoading(false);
    }
  }, [workerId]);

  // Keep availability in sync with backend (handles 48h auto-enable, cross-device changes).
  useEffect(() => {
    if (!workerId) return;
    let disposed = false;
    observed.current = null;
    if (navigator.onLine === false) { setStatusUnavailable(true); setInitialLoading(false); }
    const event = `worker-availability-refresh:${workerId}`;
    const stop = startReadLoop({ read: () => loadAvailability({ silent: true }, () => !disposed), intervalMs: REFRESH_INTERVAL_MS, maxFailures: 3, events: [event] });
    const refresh = () => { if (!disposed) window.dispatchEvent(new Event(event)); };

    // Pick up Admin approval decisions immediately (own row only, via RLS).
    const channel = supabase
      .channel(`worker-approval-${workerId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "workers", filter: `id=eq.${workerId}` }, payload => {
        const next = payload.new as Record<string, unknown>;
        const fields = ['is_available', 'approval_status', 'availability_requires_approval'];
        if (observed.current && fields.every(field => field in next && next[field] === observed.current?.[field])) return;
        refresh();
      })
      .subscribe();

    return () => {
      disposed = true;
      void supabase.removeChannel(channel);
      stop();
    };
  }, [workerId, loadAvailability]);


  const handleToggle = async () => {
    if (loading || toggleFlight.current) return;
    toggleFlight.current = true;
    try {
    const newValue = !isAvailable;

    // HARD BLOCK: Admin approval. Re-read the shared status at tap time.
    if (newValue) {
      const { data: row, error: apprErr } = await boundedRead(() => supabase
        .from("workers")
        .select("approval_status, availability_requires_approval")
        .eq("id", workerId)
        .single());
      if (apprErr || !row) { toast({ title: displayText('Could not reach Didi Now. Please try again.'), variant: 'destructive' }); return; }
      const state = approvalState(row);
      setApproval(state);
      if (apprErr || !workerApproved(row)) {
        setIsAvailable(false);
        toast({
          title: displayText(state === "rejected" || state === "suspended" ? APPROVAL_REJECTED_MESSAGE : APPROVAL_WAIT_MESSAGE),
          variant: "destructive",
        });
        return;
      }
    }

    // HARD BLOCK: cannot go online without valid saved slots. Re-read the
    // worker's saved slots from the backend at tap time (never trust a cached prop).
    if (newValue) {
      const { data: slotRows, error: slotErr } = await boundedRead(() => supabase
        .from("worker_availability")
        .select("slots")
        .eq("worker_id", workerId));
      if (slotErr || !slotRows) { toast({ title: displayText('Could not reach Didi Now. Please try again.'), variant: 'destructive' }); return; }
      const slotsOk = canTurnOn(true, slotRows);
      if (!slotsOk) {
        setIsAvailable(false);
        toast({
          title: displayText("Select slot to start bookings"),
          description: displayText("Please select your available time slots before going online."),
          variant: "destructive",
          action: (
            <ToastAction altText={displayText("Set Availability")} onClick={() => onNoSlots?.()}>
              {displayText("Set Availability")}
            </ToastAction>
          ),
        });
        return;
      }
    }

    // HARD BLOCK: no internet — bookings can't be delivered.
    if (newValue && !networkOnline) {
      toast({
        title: displayText("No internet connection"),
        description: displayText("Reconnect to Wi-Fi or mobile data to go online."),
        variant: "destructive",
      });
      return;
    }

    // HARD BLOCK: FCM/notifications not healthy — worker would silently miss bookings.
    // Trigger repair automatically and prompt the parent to guide the worker.
    if (newValue && !pushHealthy) {
      toast({
        title: displayText("Booking alerts not ready"),
        description: displayText("Fixing notifications in the background. You'll be able to go online once it's ready."),
        variant: "destructive",
      });
      onPushUnhealthy?.();
      return;
    }

    // Soft warning: onboarding incomplete (allow going online)
    if (newValue && !onboardingComplete) {
      toast({
        title: displayText("Setup incomplete"),
        description: displayText("Complete your profile setup to receive more bookings."),
      });
      onOnboardingIncomplete?.();
    }

    setPressed(true);
    setTimeout(() => setPressed(false), 200);
    setLoading(true);

    // OFF may display immediately; ON is shown only after the server accepts all mandatory gates.
    const prevValue = isAvailable;
    if (!newValue) setIsAvailable(false);

    try {
      // Secure path: call the authenticated Edge Function
      const { data, error } = await supabase.functions.invoke("update-availability", {
        body: buildAvailabilityRequest(newValue, "toggle_tap"),
      });
      
      if (newValue && (error || !data?.ok) && await isBankVerificationRequired(error, data)) {
        setIsAvailable(prevValue);
        toast({ title: displayText(BANK_VERIFICATION_REQUIRED_TITLE), description: displayText(BANK_VERIFICATION_REQUIRED_MESSAGE), variant: "destructive" });
        return;
      }
      if (error) throw error;
      if (!data.ok) throw new Error(data.error || "Failed to update availability");
      setIsAvailable(newValue);
      
      toast({
        title: newValue ? t("home.nowAvailable") : t("home.nowUnavailable"),
        description: newValue
          ? t("home.willReceiveAlerts")
          : displayText("You won't receive new booking requests while unavailable."),
      });
    } catch (error: unknown) {
      console.error("Error updating availability:", error);
      // Roll back optimistic flip if backend update failed.
      setIsAvailable(prevValue);
      toast({
        title: displayText("Error"),
        description: displayText("Could not change. Please try again."),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
    } catch { toast({ title: displayText('Could not reach Didi Now. Please try again.'), variant: 'destructive' }); }
    finally { toggleFlight.current = false; }
  };


  if (statusUnavailable && statusOwner !== workerId) return <div role="alert"><p>{displayText('Could not reach Didi Now. Please try again.')}</p><button onClick={()=>void loadAvailability()}>{displayText('Try again')}</button></div>;
  if (initialLoading || statusOwner !== workerId) {
    return (
      <div className={`rounded-xl p-4 bg-muted animate-pulse ${className || ""}`} style={{ height: 62 }} />
    );
  }

  const approvalLocked = approval !== "approved" && approval !== "legacy_pending_review";
  const view = availabilityView({
    isAvailable,
    payoutReady: true,
    pushHealthy,
    hasSlots: hasAvailabilitySlots,
  });
  const text = AVAILABILITY_VIEW_TEXT[view];
  const bg = view === "ready" ? "#166534" : view === "off" ? "#b91c1c" : "#b45309";

  return (
    <div
      className={`rounded-xl px-4 py-3 transition-colors duration-300 ${className || ""}`}
      style={{ backgroundColor: bg }}
      aria-live="polite"
    >
      {statusUnavailable&&<p role="alert" className="text-sm text-white">{displayText('Could not refresh. Showing last confirmed information.')}</p>}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Label className="text-lg font-bold leading-tight cursor-pointer select-none text-white">
              {displayText(text.heading)}
            </Label>
          </div>
          <p className="text-sm text-white/90 leading-snug">
            {loading ? displayText("Saving...") : displayText(text.description)}
          </p>
        </div>

        <div className="flex flex-col items-center gap-0.5 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={isAvailable}
            aria-busy={loading}
            disabled={loading || (approvalLocked && !isAvailable)}
            aria-disabled={loading || (approvalLocked && !isAvailable)}
            onClick={handleToggle}
            className="relative inline-flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            style={{
              width: 60,
              height: 32,
              backgroundColor: isAvailable ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.3)",
              transform: pressed ? "scale(0.95)" : "scale(1)",
              transition: "background-color 300ms ease-in-out, transform 200ms ease-in-out",
            }}
          >
            <span
              className="flex items-center justify-center rounded-full bg-white shadow-lg"
              style={{
                width: 26,
                height: 26,
                transform: isAvailable ? "translateX(31px)" : "translateX(3px)",
                transition: "transform 300ms ease-in-out",
              }}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" style={{ color: bg }} />}
            </span>
          </button>
          <span className="text-xs font-bold text-white">{isAvailable ? displayText("ON") : displayText("OFF")}</span>
        </div>
      </div>
      {approvalLocked && (
        <p className="mt-2 rounded-lg bg-black/20 px-3 py-2 text-sm font-semibold text-white" role="status">
          {displayText(approval === "rejected" || approval === "suspended" ? APPROVAL_REJECTED_MESSAGE : APPROVAL_WAIT_MESSAGE)}
        </p>
      )}
    </div>
  );
}
