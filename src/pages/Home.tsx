import { useBankDetails } from "@/hooks/useBankDetails";
import { bankAccountState } from "@/lib/bankSelfService";
import { AddBankDetailsCard } from "@/components/bank/AddBankDetailsCard";
import { shouldRedirectToSetup } from "@/lib/availabilityGate";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useWorkerRatings } from "@/hooks/useWorkerRatings";
import { useWorkerPriority } from "@/hooks/useWorkerPriority";
import { useLateStartPriority } from "@/hooks/useLateStartPriority";
import { useWorkerProfile } from "@/hooks/useWorkerProfile";
import { useUnifiedBookingAlerts } from "@/hooks/useUnifiedBookingAlerts";
import { useActiveJob } from "@/hooks/useActiveJob";
import { useBookingRequestsRealtime } from "@/hooks/useBookingRequestsRealtime";
import { useBookingPollingFallback } from "@/hooks/useBookingPollingFallback";
import { usePushHealthGuard } from "@/hooks/usePushHealthGuard";
import { useAutoHeal } from "@/hooks/useAutoHeal";
import { useWorkerHealth } from "@/hooks/useWorkerHealth";
import { useStartupHealthAudit } from "@/hooks/useStartupHealthAudit";
import { WorkerHealthBadge } from "@/components/WorkerHealthBadge";
import HomePerformanceCard from "@/components/HomePerformanceCard";

import ActiveJobCard from "@/components/ActiveJobCard";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { UpcomingBookingsBar } from "@/components/UpcomingBookingsBar";
// Notification health banners removed — token repair is fully automatic via useAutoPushRepair.
import { OnboardingChecklist, useOnboardingStatus } from "@/components/OnboardingChecklist";
import { BatteryReminderCard } from "@/components/BatteryReminderCard";
import { NotificationsOffDialog } from "@/components/NotificationsOffDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Bell, X, LogOut, AlertTriangle, RefreshCw, ShieldAlert, Clock } from "lucide-react";
import { Capacitor } from '@capacitor/core';
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "react-i18next";
import { useToast } from "@/hooks/use-toast";
import { DEMO_WORKER, DEMO_ACTIVE_JOB, DEMO_BOOKINGS } from "@/config/demoData";
import { HomeTrainingVideoSlot } from "@/components/HomeTrainingVideoSlot";
import { useAfterFirstLoad } from "@/hooks/useAfterFirstLoad";
// Movement monitoring is owned by App.tsx — no imports needed here.

const AuthBridge = window.Capacitor?.Plugins?.AuthBridge;
export default function Home() {
  useWorkerLanguage();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, session } = useAuth();
  const { toast } = useToast();
  
  // Check for guest mode
  const isGuestMode = localStorage.getItem('guest_mode') === 'true';
  
  // Use demo data in guest mode, real data otherwise
  const { worker: realWorker, loading: workerLoading, error: workerError, updateAvailability, refetch: refetchWorker } = useWorkerProfile(user?.id);
  const { activeJob: realActiveJob, ongoingBookingIds = [], loading: bookingLoading, error: bookingError, refreshError: bookingRefreshError, retrying: bookingRetrying, updateJobStatus, refetch: refetchActiveJob } = useActiveJob(user?.id);
  // Booking information comes first: ratings, score and the training video wait until it has answered (or 4 s).
  const secondaryReady = useAfterFirstLoad(!bookingLoading, 4000);
  
  const worker = isGuestMode ? DEMO_WORKER : realWorker;
  const activeJob = isGuestMode ? null : realActiveJob;
  const { summary: ratingSummary } = useWorkerRatings(isGuestMode || !secondaryReady ? null : realWorker?.id);
  const priority = useWorkerPriority(isGuestMode || !secondaryReady ? null : realWorker?.id);
  const lateStart = useLateStartPriority(activeJob?.id ?? "", !!activeJob && activeJob.start_otp_required === true && !activeJob.started_at);

  // Bank status is display-only on Home, so it waits for the booking answer like the other secondary reads.
  const { bank } = useBankDetails(isGuestMode || !secondaryReady ? null : user?.id);

  // Onboarding status: checks service_types, community, availability slots
  const onboarding = useOnboardingStatus(
    isGuestMode ? undefined : worker?.id,
    isGuestMode ? null : worker,
    isGuestMode ? null : bank
  );

  const slotsStatus: boolean | null = onboarding.availabilitySlotsKnown ? onboarding.hasAvailabilitySlots : null;

  // Mandatory availability: a worker with no valid saved slots is sent to the
  // slots screen once per session (no loops; never turns availability ON).
  useEffect(() => {
    if (!worker?.id) return;
    const key = `availability_setup_redirected_${worker.id}`;
    const already = sessionStorage.getItem(key) === "1";
    if (shouldRedirectToSetup({
      hasSlots: slotsStatus,
      pathname: window.location.pathname,
      alreadyRedirected: already,
      isGuest: isGuestMode,
    })) {
      sessionStorage.setItem(key, "1");
      navigate("/availability?setup=1");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worker?.id, slotsStatus]);

  // Push health guard: mandatory token validation
  const pushHealth = usePushHealthGuard(isGuestMode ? undefined : user?.id);

  // Startup health audit (silent) — one-shot on cold launch
  useStartupHealthAudit(isGuestMode ? undefined : user?.id);

  // Unified Worker Health Engine
  const workerHealth = useWorkerHealth(isGuestMode ? undefined : worker?.id, pushHealth);

  // Repair only missing services; working hours require an explicit worker save.
  useAutoHeal(isGuestMode ? undefined : worker?.id, isGuestMode ? null : worker);

  // Heartbeat writes live in the global useWorkerHeartbeat (App). Pending-offer
  // backup checks are done only by useBookingPollingFallback below.
  const isOnline = !!worker?.is_available;

  // Layer 2: Realtime subscription on booking_requests
  useBookingRequestsRealtime(isGuestMode ? undefined : worker?.id, isOnline);

  // Layer 3: Server-side polling fallback (10s foreground / 30s background,
  // plus immediate checks on open / resume / reconnect)
  useBookingPollingFallback(isGuestMode ? undefined : worker?.id, isOnline);
  
  const [toggling, setToggling] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [showWebPushBanner, setShowWebPushBanner] = useState(false);

  // Note: FCM initialization is handled in App.tsx, no need to duplicate here

  // CRITICAL: Ensure JWT is saved on native platform for overlay functionality
  useEffect(() => {
    const ensureJWTSaved = async () => {
      if (!Capacitor.isNativePlatform() || !AuthBridge) {
        console.log('⚠️ Not native platform or AuthBridge unavailable');
        return;
      }
      if (!session?.access_token) {
        console.log('⚠️ No session or access token available');
        return;
      }
      try {
        console.log('🔐 [Home] Verifying JWT in native storage...');

        // Check if JWT exists and matches current session
        const stored = await AuthBridge.getToken();
        if (stored?.token === session.access_token) {
          console.log('✅ [Home] JWT already saved correctly');
          return;
        }
        console.log('🔐 [Home] JWT missing or outdated, saving now...');

        // Save with retry logic
        for (let attempt = 1; attempt <= 3; attempt++) {
          await AuthBridge.saveToken({
            token: session.access_token
          });
          await new Promise(resolve => setTimeout(resolve, 100));
          const verify = await AuthBridge.getToken();
          if (verify?.token === session.access_token) {
            console.log(`✅ [Home] JWT saved successfully on attempt ${attempt}`);
            return;
          }
          console.warn(`❌ [Home] JWT verification failed on attempt ${attempt}`);
        }
        console.error('❌ [Home] Failed to save JWT after 3 attempts');
      } catch (error) {
        console.error('❌ [Home] Error ensuring JWT saved:', error);
      }
    };
    ensureJWTSaved();
  }, [session]);

  // Check if notification permission is default (not granted or denied)
  useEffect(() => {
    if (!Capacitor.isNativePlatform() && typeof Notification !== 'undefined') {
      const permission = Notification.permission;
      console.log('📱 Notification permission:', permission);
      if (permission === 'default') {
        setShowWebPushBanner(true);
      }
    }
  }, []);
  const matches = (b: { service_type: string; community: string }) => {
    const inService = worker?.service_types?.includes?.(b.service_type);
    const inCommunity = (worker?.communities || [worker?.community]).includes?.(b.community);
    return !!(inService && inCommunity);
  };
  const {
    pending,
    accept,
    reject,
    clearAlert
  } = useUnifiedBookingAlerts(user?.id, isOnline, matches, worker?.id);

  // Movement tracking lifecycle is owned globally by App.tsx (useActiveJob-driven)
  // so it keeps running when the worker navigates to Profile/Bookings/Availability.
  // Do NOT start/stop monitoring from Home — that caused tracking to die on nav.

  const handleToggle = async (value: boolean) => {
    if (isGuestMode) {
      toast({
        title: displayText("Guest Mode"),
        description: displayText("Create an account to change availability"),
        variant: "default",
      });
      return;
    }
    
    setToggling(true);
    await updateAvailability(value);
    setToggling(false);
  };
  
  const handleStatusUpdate = async (status: string) => {
    if (isGuestMode) {
      toast({
        title: displayText("Guest Mode"),
        description: displayText("Create an account to update job status"),
        variant: "default",
      });
      return;
    }

    setUpdating(true);
    if (!activeJob) return;
    await updateJobStatus(activeJob.id, status);
    await refetchWorker();
    setUpdating(false);
  };
  

  const handleLogoutFromGuest = () => {
    localStorage.removeItem('guest_mode');
    navigate('/auth');
  };

  // Guard: Don't render if user is not loaded yet in non-guest mode
  if (!user && !isGuestMode) {
    return <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">{displayText("Loading...")}</div>
      </div>;
  }
  return <div className="min-h-screen">
      {/* Guest Mode Banner */}
      {isGuestMode && (
        <div className="bg-amber-500/90 text-white px-4 py-3 text-center text-sm font-medium flex items-center justify-center gap-2">
          {displayText("👀 Exploring in Guest Mode • Create account to receive real bookings")}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogoutFromGuest}
            className="text-white hover:text-white/80 hover:bg-white/20"
          >
            <LogOut className="h-4 w-4 mr-1" />
            {displayText("Exit")}
          </Button>
        </div>
      )}

      {/* Fixed Availability Toggle - Hidden in guest mode */}
      {!isGuestMode && !activeJob && (
        <div className="fixed top-0 left-0 right-0 z-20 bg-background border-b border-border" style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 24px)' }}>
          <div className="p-2 px-4">
            <AvailabilityToggle
              workerId={worker?.id ?? ""}
              pushHealthy={pushHealth.isHealthy}
              onPushUnhealthy={async () => {
                if (pushHealth.isChecking) {
                  toast({
                    title: displayText("Preparing booking alerts"),
                    description: displayText("Please wait while the app restores push notifications in the background."),
                  });
                  return;
                }

                const ok = await pushHealth.repair();
                if (ok) {
                  toast({ title: displayText("Booking alerts restored"), description: displayText("You can now go online.") });
                } else {
                  toast({
                    title: displayText("Booking alerts still unavailable"),
                    description: displayText("Please enable notifications and try the backup refresh again."),
                    variant: 'destructive',
                  });
                }
              }}
              onboardingComplete={onboarding.isComplete}
              onOnboardingIncomplete={() => {
                // Scroll to onboarding checklist
                const el = document.getElementById('onboarding-checklist');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              hasAvailabilitySlots={onboarding.hasAvailabilitySlots}
              onNoSlots={() => navigate('/availability')}
            />
          </div>
        </div>
      )}


      {/* Main Content with top padding for fixed header */}
      <div className={`p-4 space-y-4 pb-32 ${isGuestMode ? "pt-4" : activeJob ? "pt-[max(env(safe-area-inset-top,0px),24px)]" : "pt-32"}`}>
      {!isGuestMode&&workerError&&<div role="alert"><p>{displayText(realWorker?'Could not refresh. Showing last confirmed information.':'Failed to load your profile')}</p><Button variant="outline" onClick={refetchWorker}>{displayText('Try again')}</Button></div>}

      {/* Worker Health badge — unified status from all signals */}
      {!isGuestMode && worker && workerHealth.status !== "ready" && (
        <WorkerHealthBadge
          health={workerHealth}
          onRepair={async () => {
            if (pushHealth.isChecking) return;
            const ok = await pushHealth.repair();
            toast({
              title: ok ? displayText("Booking alerts restored") : displayText("Still unable to restore"),
              description: ok
                ? displayText("You're ready to receive bookings.")
                : displayText("Please open Device Readiness to fix remaining issues."),
              variant: ok ? "default" : "destructive",
            });
            if (!ok) navigate("/device-readiness");
          }}
        />
      )}

      {!isGuestMode && worker && !activeJob && (
        <HomePerformanceCard
          priorityScore={priority.isError ? null : priority.data?.score}
          rating={ratingSummary.data?.average}
          totalRatings={ratingSummary.data?.count}
        />
      )}


      <HomeTrainingVideoSlot isGuest={isGuestMode} hasActiveJob={!!activeJob} hasWorker={!!worker && secondaryReady} />

      {!isGuestMode && worker && !activeJob && bank && bankAccountState(bank.setup, bank.payoutEligible) !== "ready" && (
        <AddBankDetailsCard bank={bank} onOpen={() => navigate('/account-details')} />
      )}

      {!isGuestMode && worker && !activeJob && <BatteryReminderCard />}

      {/* Onboarding Checklist */}
      {!isGuestMode && worker && !activeJob && (
        <div id="onboarding-checklist">
          <OnboardingChecklist
            workerId={worker.id}
            worker={worker}
            bank={bank}
          />
        </div>
      )}

      {/* Push health self-heals silently. Only after 3+ failed auto-repairs do we show worker-friendly guidance. */}
      {Capacitor.isNativePlatform() && !isGuestMode && pushHealth.permissionKnown && !pushHealth.isChecking && !pushHealth.isHealthy && pushHealth.manualRepairRequired && (
        <NotificationsOffDialog
          permissionGranted={pushHealth.permissionGranted}
          onRetry={async () => {
            const ok = await pushHealth.repair();
            toast({
              title: ok ? displayText("Booking alerts restored") : displayText("Booking alerts still unavailable"),
              description: ok
                ? displayText("Checks look good. Keep the app installed and notifications on.")
                : displayText("Please open Device Readiness to fix remaining issues."),
              variant: ok ? "default" : "destructive",
            });
            return ok;
          }}
        />
      )}
        
      {/* Web Push Banner */}
      {showWebPushBanner && !activeJob && <Card className="p-4 bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800 relative">
          <button onClick={() => setShowWebPushBanner(false)} className="absolute top-2 right-2 p-1 hover:bg-blue-100 dark:hover:bg-blue-900 rounded">
            <X className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </button>
          <div className="flex items-start gap-3 pr-6">
            <Bell className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-sm text-blue-900 dark:text-blue-100 mb-1">
                {t('home.enableWebPush')}
              </h3>
              <p className="text-xs text-blue-700 dark:text-blue-300 mb-2">
                {t('home.enableWebPushDesc')}
              </p>
              <Button size="sm" onClick={() => {
              setShowWebPushBanner(false);
              navigate('/troubleshoot');
            }} className="bg-blue-600 hover:bg-blue-700 text-white h-8 text-xs">
                {t('home.enableInSettings')}
              </Button>
            </div>
          </div>
        </Card>}

      {!isGuestMode && bookingLoading && !activeJob && <div role="status" className="mt-6 flex min-h-40 items-center justify-center gap-2 rounded-lg bg-muted text-muted-foreground"><RefreshCw className="h-5 w-5 animate-spin" />{displayText("Loading booking…")}</div>}
      {!isGuestMode && bookingError && !bookingLoading && !activeJob && (
        <div role="alert" data-testid="booking-load-error" className="mt-6 flex min-h-40 flex-col items-center justify-center gap-3 rounded-lg bg-muted p-4 text-center text-muted-foreground">
          <AlertTriangle className="h-6 w-6" />
          <p>{displayText("Could not connect to Didi Now.")}</p>
          <Button onClick={() => { void refetchActiveJob(); }} disabled={bookingRetrying} className="min-h-12 min-w-40">
            <RefreshCw className={`mr-2 h-4 w-4 ${bookingRetrying ? "animate-spin" : ""}`} />{displayText("Try again")}
          </Button>
        </div>
      )}
      {ongoingBookingIds.length > 1 && <div role="alert" className="rounded-lg border p-3" data-testid="multiple-ongoing-bookings">
        {t('booking.multipleOngoing', 'More than one ongoing booking was found. Please contact support for Admin investigation.')}
        <p className="break-all text-xs text-muted-foreground">{ongoingBookingIds.join(', ')}</p>
        <Button variant="link" onClick={() => navigate('/contact-support')}>{displayText('Contact & Support')}</Button>
      </div>}
      {activeJob && <div className="pt-6 sm:pt-8">{bookingRefreshError&&<p role="alert">{displayText('Could not refresh. Showing last confirmed information.')}</p>}<ActiveJobCard booking={activeJob} onStatusUpdate={handleStatusUpdate} updating={updating} onRefresh={refetchActiveJob} lateStartPriority={lateStart.isError ? null : lateStart.data} /></div>}
      
      {/* Guest Mode Logout Button - Big Red */}
      {isGuestMode && (
        <Button
          variant="destructive"
          size="lg"
          onClick={handleLogoutFromGuest}
          className="w-full py-6 text-lg"
        >
          <LogOut className="h-5 w-5 mr-2" />
          {t('common.logout', 'Logout')}
        </Button>
      )}
      
      </div>

      {/* Notification/token health self-heals silently — no worker-facing banner. */}


      {/* Upcoming Bookings Bar */}
      {!isGuestMode && worker && <UpcomingBookingsBar userId={user?.id} excludeBookingId={activeJob?.id} />}

      {/* Block bookings if no time slots selected */}
      {!isGuestMode && worker && !activeJob && !onboarding.hasAvailabilitySlots && (
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogHeader>
              <div className="flex items-center justify-center mb-2">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <Clock className="w-6 h-6 text-primary" />
                </div>
              </div>
              <AlertDialogTitle className="text-center">{displayText("Select slot to start bookings")}</AlertDialogTitle>
              <AlertDialogDescription className="text-center">
                {displayText("You haven't selected any time slots. Please choose your available hours to start receiving bookings.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction onClick={() => navigate('/availability')} className="w-full">
                {displayText("Set my time slots")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>;
}