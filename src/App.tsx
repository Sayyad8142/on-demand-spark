import { reminderNavigationDecision } from '@/lib/reminderNavigation';
import { BANK_REGISTERED_EVENT, PAYOUT_SUCCESS_EVENT, payoutTapPath, takePendingPayoutNavigation } from "@/lib/payoutSuccessNotification";
import { refreshPayoutReads } from "@/lib/payoutRefresh";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate, useLocation } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { useTranslation } from "react-i18next";
import { App as CapApp } from "@capacitor/app";
import { AuthProvider } from "@/contexts/AuthContext";
import { useAuth } from "@/hooks/useAuth";
import { useAutoPushRepair } from "@/hooks/useAutoPushRepair";
import { usePostBootVerification } from "@/hooks/usePostBootVerification";
import { usePermissionRegressionWatch } from "@/hooks/usePermissionRegressionWatch";
import { useFCMTokenSync } from "@/hooks/useFCMTokenSync";
import { useAppState } from "@/hooks/useAppState";
import { useWorkerHeartbeat } from "@/hooks/useWorkerHeartbeat";
import { useVerifiedAppOpen } from "@/hooks/useVerifiedAppOpen";
import { useUpdateDecision } from "@/hooks/useUpdateDecision";
import { useBookingOfferVisible } from "@/hooks/useBookingOfferVisible";
import { SoftUpdateSheet, UpdateAfterJobBanner } from "@/components/SoftUpdateSheet";
import { initNativePush } from "@/native/push";
import { stopAllPushListeners } from "@/lib/pushListenerLifetime";
import { tryAccept } from "@/lib/bookingActions";
import { invalidateOffer, markAcceptedByMe, getCurrentAlert } from "@/services/bookingAlertCoordinator";
import { classifyAcceptResult } from "@/lib/acceptOutcome";
import { acceptMessage } from "@/lib/acceptMessage";
import { claimDeviceAcceptance, releaseDeviceAcceptance } from "@/lib/deviceAcceptLock";
import {
  checkBatteryState,
  checkNotificationPermission,
  checkOverlayState,
  checkBookingChannel,
  requestBatteryExemption,
  requestNotificationPermission,
} from "@/lib/permissions";
// requestLocationPermissions intentionally not imported — see startup effect note below.
import { isSetupBlockingV2, shouldShowBatteryPrompt, snoozeBattery, clearAccountSetupState } from "@/lib/setupGate";
import { toast as sonnerToast } from "sonner";
import { markOtaBootSuccess, runOtaCycle } from "@/lib/liveUpdate";
import { OTA_DELIVERY_ENABLED } from "@/lib/otaSafety";
import { isSafeToInterrupt } from "@/lib/workSafety";
import { getWorkState, setWorkState } from "@/lib/workStateStore";
import { holdConfirmedAcceptance, resolveConfirmedAcceptance } from "@/lib/criticalOperations";
import { logAppHealth } from "@/lib/appHealthLog";
import { CANCELLATION_CONFIRMED_EVENT, handleCancellationSignal, installCancellationHandling, type CancellationDetail } from "@/lib/customerCancellation";
import { captureStartupScope } from "@/lib/startupSession";
import CancellationAlert from "@/components/CancellationAlert";
import { presentNativeCancellation } from "@/lib/nativeCancellation";
import { startCancellationVoice, stopCancellationVoice } from "@/lib/cancellationVoice";
import { startOtpReminderVoice, stopOtpReminderVoice } from "@/lib/otpReminderVoice";
import { useOtpReminderEscalation, logOtpReminderEvent } from "@/hooks/useOtpReminderEscalation";
import { useWorkerOperationalState } from "@/hooks/useWorkerOperationalState";
import { useDeletedWorkerSession } from "@/hooks/useDeletedWorkerSession";
import { useWorkerProfile } from "@/hooks/useWorkerProfile";
import { lazyPage } from "@/lib/lazyPage";
import { createDeferredResume } from "@/lib/deferredResume";
import Auth from "./pages/Auth";
import {useRegistrationDestination} from '@/hooks/useRegistrationDestination';
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import ForceUpdateScreen from "./pages/ForceUpdateScreen";
import BatteryOnboarding from "./pages/BatteryOnboarding";
import OtpVerify from "./pages/OtpVerify";
import WorkerBlocked from "./pages/WorkerBlocked";
import CompleteBooking from "./pages/CompleteBooking";
import StartBooking from "./pages/StartBooking";
import StartOtpReminderManager from "@/components/StartOtpReminderManager";
import BottomNav from "./components/BottomNav";
import PermissionOnboarding from "./components/PermissionOnboarding";
import OtpPendingBanner from "./components/OtpPendingBanner";
import { useActiveJob } from "@/hooks/useActiveJob";

// Screens opened on demand: their code is loaded only when the worker goes there.
// Home, sign-in, Start/End OTP, blocked and update screens stay in the first load.
const Bookings = lazyPage(() => import("./pages/Bookings"));
const BankOnboarding = lazyPage(() => import("./pages/BankOnboarding"));
const Leaderboard = lazyPage(() => import("./pages/Leaderboard"));
const TestBooking = lazyPage(() => import("./pages/TestBooking"));
const Profile = lazyPage(() => import("./pages/Profile"));
const ScoreHistory = lazyPage(() => import("./pages/ScoreHistory"));
const ServicePricing = lazyPage(() => import("./pages/ServicePricing"));
const Settings = lazyPage(() => import("./pages/Settings"));
const Troubleshoot = lazyPage(() => import("./pages/Troubleshoot"));
const VerifyPush = lazyPage(() => import("./pages/VerifyPush"));
const DevCacheReset = lazyPage(() => import("./pages/DevCacheReset"));
const Availability = lazyPage(() => import("./pages/Availability"));
const PrivacyPolicy = lazyPage(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazyPage(() => import("./pages/TermsOfService"));
const ContactSupport = lazyPage(() => import("./pages/ContactSupport"));
const CustomerReviews = lazyPage(() => import("./pages/CustomerReviews"));
// WORKER_REVIEW_ADMIN_IMPORT_BEGIN
const AdminDiagnosticGate = lazyPage(() => import("./components/AdminDiagnosticGate"));
const AdminUploadQr = lazyPage(() => import("./pages/AdminUploadQr"));
const AdminTokenHealth = lazyPage(() => import("./pages/AdminTokenHealth"));
const AdminPriorityShadow = lazyPage(() => import("./pages/AdminPriorityShadow"));
const AdminDispatchTelemetry = lazyPage(() => import("./pages/AdminDispatchTelemetry"));
// WORKER_REVIEW_ADMIN_IMPORT_END
const AuthDebug = lazyPage(() => import("./pages/AuthDebug"));
const Earnings = lazyPage(() => import("./pages/Earnings"));
const DeviceReadiness = lazyPage(() => import("./pages/DeviceReadiness"));
const BookingDiagnostics = lazyPage(() => import("./pages/BookingDiagnostics"));
const ReconnectReminder = lazyPage(() => import("./pages/ReconnectReminder"));
const AccountDetails = lazyPage(() => import("./pages/AccountDetails"));

const queryClient = new QueryClient();
// Native-only payout displays: JS refreshes payout/bank screens without repeating a notification.
if (typeof window !== "undefined") {
  const refreshPayouts = () => {
    void refreshPayoutReads(queryClient);
  };
  window.addEventListener(PAYOUT_SUCCESS_EVENT, refreshPayouts);
  window.addEventListener(BANK_REGISTERED_EVENT, refreshPayouts);
}

function StartupSplash({ label = "Loading..." }: { label?: string }) {
  useWorkerLanguage();
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
        <p className="text-muted-foreground">{displayText(label)}</p>
      </div>
    </div>
  );
}

function ProtectedRoute({ children, showNav = false }: { children: React.ReactNode; showNav?: boolean }) {
  const operational = useDeletedWorkerSession();
  const { user, session, loading, authUnavailable, retryAuth } = useAuth();
  const isGuestMode = localStorage.getItem('guest_mode') === 'true';

  // Auth still restoring — never show login flash.
  if (loading) {
    console.log('[AUTH_ROUTE_REDIRECT] ProtectedRoute waiting on auth init');
    return <StartupSplash label="Loading session..." />;
  }
  if (authUnavailable && !user && !session && !isGuestMode) return <div className="p-4"><p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p><button onClick={retryAuth}>{displayText('Try again')}</button></div>;

  // Allow guest mode access to /home only
  if (!user && !session && !isGuestMode) {
    console.log('[AUTH_ROUTE_REDIRECT] ProtectedRoute → /auth (no session)');
    return <Navigate to="/auth" replace />;
  }

  if (!isGuestMode && (operational.isPending || operational.isFetching && !operational.data)) return <StartupSplash label="Checking..." />;
  if (!isGuestMode && operational.isError) return <div className="p-4"><p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p><Button onClick={() => void operational.refetch()}>{displayText('Try again')}</Button></div>;
  if (operational.data?.status === 'reauthentication_required') return <div className="mx-auto max-w-md space-y-4 p-4"><p role="alert">{displayText(operational.data.registration_restricted ? 'Registration with this number is temporarily restricted. Please contact your Didi Now manager.' : 'Please verify your phone number again.')}</p>{!operational.data.registration_restricted && <Button asChild><Link to="/auth?reauthenticate=1&registration=1">{displayText('Login')}</Link></Button>}<Button asChild className="min-h-12 bg-[#16A34A] text-white hover:bg-[#15803D]"><a href="tel:8008180018">{displayText('Call manager')}</a></Button><Button variant="outline" onClick={() => void operational.refetch()}>{displayText('Try again')}</Button></div>;
  // Existing verified new applicants retain the supported onboarding route; reset-only
  // creation stays gated by the Admin registration/phone-uniqueness contract.
  if (!operational.isFetching && operational.data?.status === 'fresh_registration_required' && window.location.pathname !== '/bank-onboarding') return <Navigate to="/auth?reauthenticate=1&registration=1" replace />;

  return (
    <>
      <div className={showNav ? "pb-16" : ""}>
        {children}
      </div>
      {showNav && <BottomNav />}
    </>
  );
}

/** Wrapper for /auth — keeps splash visible during session restore so the
 *  Login screen never flashes when a valid session is being re-hydrated. */
function PublicAuthRoute({ children }: { children: React.ReactNode }) {
  const { user, session, loading, authUnavailable, retryAuth } = useAuth();
  const reauthenticating = new URLSearchParams(useLocation().search).get('reauthenticate') === '1';
  const destination=useRegistrationDestination(loading||reauthenticating?'':user?.id??session?.user.id??'');
  const isGuestMode = typeof window !== 'undefined' && localStorage.getItem('guest_mode') === 'true';
  if (loading) {
    console.log('[AUTH_ROUTE_REDIRECT] /auth waiting on auth init');
    return <StartupSplash label="Restoring session..." />;
  }
  if (authUnavailable && !isGuestMode) return <div className="p-4"><p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p><button onClick={retryAuth}>{displayText('Try again')}</button></div>;
  if (reauthenticating) return <>{children}</>;
  if (user || session || isGuestMode) {
    if(!isGuestMode && destination.isPending)return <StartupSplash label="Checking..."/>;
    if(!isGuestMode && destination.isError)return <div className="p-4"><p>{displayText('Could not reach Didi Now. Please try again.')}</p><button onClick={()=>void destination.refetch()}>{displayText('Try again')}</button></div>;
    if(destination.data==='/bank-onboarding')return <Navigate to="/bank-onboarding" replace/>;
    console.log('[AUTH_ROUTE_REDIRECT] /auth → /home (already authenticated)');
    return <Navigate to="/home" replace />;
  }
  return <>{children}</>;
}

/** Root "/" — decide based on auth state, never redirect to /auth blindly. */
function RootRedirect() {
  const { user, session, loading, authUnavailable, retryAuth } = useAuth();
  const destination=useRegistrationDestination(loading?'':user?.id??session?.user.id??'');
  const isGuestMode = typeof window !== 'undefined' && localStorage.getItem('guest_mode') === 'true';
  if (loading) {
    console.log('[AUTH_ROUTE_REDIRECT] / waiting on auth init');
    return <StartupSplash label="Starting..." />;
  }
  if (authUnavailable && !isGuestMode) return <div className="p-4"><p role="alert">{displayText('Could not reach Didi Now. Please try again.')}</p><button onClick={retryAuth}>{displayText('Try again')}</button></div>;
  if (user || session || isGuestMode) {
    if(!isGuestMode && destination.isPending)return <StartupSplash label="Checking..."/>;
    if(!isGuestMode && destination.isError)return <div className="p-4"><p>{displayText('Could not reach Didi Now. Please try again.')}</p><button onClick={()=>void destination.refetch()}>{displayText('Try again')}</button></div>;
    if(destination.data==='/bank-onboarding')return <Navigate to="/bank-onboarding" replace/>;
    return <Navigate to="/home" replace />;
  }
  return <Navigate to="/auth" replace />;
}


/** Reports the current screen to AppInner (which sits outside the router) for update safety. */
function RoutePathReporter({ onPath }: { onPath: (p: string) => void }) {
  const { pathname } = useLocation();
  useEffect(() => { onPath(pathname); }, [pathname, onPath]);
  return null;
}

// Component to handle native navigation events (must be inside BrowserRouter)
function NativeNavigationHandler() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  
  useEffect(() => {
    const handleNativeNavigation = (event: CustomEvent) => {
      console.log("📱 Native navigation event received:", event.detail);
      
      const { navigateTo, screen, bookingId, payoutId, reconnectOwner } = event.detail || {};
      if (reconnectOwner) {
        const decision = reminderNavigationDecision(reconnectOwner, user?.id, authLoading, window.location.pathname);
        if (decision === 'wait') {
          (window as unknown as { __pendingReconnectNavigation?: unknown }).__pendingReconnectNavigation = event.detail;
          return;
        }
        delete (window as unknown as { __pendingReconnectNavigation?: unknown }).__pendingReconnectNavigation;
        if (decision === 'ignore') return;
      }
      const target = navigateTo || screen;
      
      if (target === "home") {
        console.log("🏠 Navigating to home screen", bookingId ? `with booking ${bookingId}` : "");
        navigate("/home");
      } else if (target === "payouts") {
        delete window.__pendingPayoutNavigation;
        window.dispatchEvent(new CustomEvent(PAYOUT_SUCCESS_EVENT, { detail: { payoutId: payoutId || null, tapped: true } }));
        navigate(payoutTapPath(payoutId));
      } else if (target === "account-details") {
        window.dispatchEvent(new CustomEvent(BANK_REGISTERED_EVENT, { detail: { tapped: true } }));
        navigate("/account-details");
      } else if (target === "test-booking") {
        navigate("/test-booking");
      } else if (target === "bookings" || target === "booking_requests") {
        console.log("📋 Navigating to bookings screen", bookingId ? `with booking ${bookingId}` : "");
        navigate("/bookings");
      }
    };
    
    window.addEventListener("nativeNavigation", handleNativeNavigation as EventListener);
    window.addEventListener("native:navigate", handleNativeNavigation as EventListener);
    const pendingReconnect = (window as unknown as { __pendingReconnectNavigation?: { reconnectOwner?: string } }).__pendingReconnectNavigation;
    if (pendingReconnect && !authLoading) handleNativeNavigation(new CustomEvent('native:navigate', { detail: pendingReconnect }));
    const pendingPayout = takePendingPayoutNavigation();
    if (pendingPayout) handleNativeNavigation(new CustomEvent("native:navigate", { detail: pendingPayout }));

    // Cold start: the native event can fire before this listener exists, so also
    // ask the practice plugin directly. The Test Booking screen re-validates login and work.
    const checkPractice = async () => {
      if (Capacitor.getPlatform() !== "android" || document.visibilityState !== "visible") return;
      if (window.location.pathname === "/test-booking") return;
      try {
        const { PracticeNotifications } = await import("@/lib/practiceNotification");
        const st = await PracticeNotifications.getState();
        if (st?.outcome === "accepted" && typeof st.acceptedAt === "number" && Date.now() - st.acceptedAt <= 600000) navigate("/test-booking");
      } catch { /* older app without plugin */ }
    };
    void checkPractice();
    document.addEventListener("visibilitychange", checkPractice);
    
    return () => {
      window.removeEventListener("nativeNavigation", handleNativeNavigation as EventListener);
      window.removeEventListener("native:navigate", handleNativeNavigation as EventListener);
      document.removeEventListener("visibilitychange", checkPractice);
    };
  }, [navigate, user?.id, authLoading]);
  
  return null;
}

function AppInner() {
  const { t } = useTranslation();
  const { session, loading: authLoading } = useAuth();
  const operational = useWorkerOperationalState(session?.user?.id);
  const workerAccountId = operational.data && operational.data.status !== 'current' ? undefined : session?.user?.id;
  useAppState(); // Refresh JWT when app comes to foreground
  useFCMTokenSync(workerAccountId); // Sync any natively-persisted FCM token to backend
  useAutoPushRepair(workerAccountId); // Auto-heal push token on login, open, and resume
  useVerifiedAppOpen(workerAccountId); // Genuine foreground opens only (inactivity reminder timer)
  const { worker, loading: workerLoading, observedAt: workerObservedAt } = useWorkerProfile(workerAccountId);
  // Global always-on worker heartbeat (works regardless of online toggle).
  // Resolve the authenticated own worker independently; a stalled profile cannot block connectivity.
  useWorkerHeartbeat(workerAccountId, worker ? {
    is_available: worker.is_available, is_busy: worker.is_busy,
    observed_at: workerObservedAt, source: "server_profile_cache",
  } : undefined);
  // Pass 3: verify recovery actually succeeded after boot/app-update.
  usePostBootVerification(workerAccountId, worker?.id);
  // Pass 3: watch for permission regressions (notification/overlay/battery) and auto-repair.
  usePermissionRegressionWatch(workerAccountId, worker?.id, !!worker?.is_available);
  const [currentPath, setCurrentPath] = useState<string>(() => (typeof window !== "undefined" ? window.location.pathname : "/"));
  const [showPermissionOnboarding, setShowPermissionOnboarding] = useState(false);
  const overlayDeclinedRef = useRef(false);
  const [showBatteryWarning, setShowBatteryWarning] = useState(false);
  const [permissionCheckLoading, setPermissionCheckLoading] = useState(false);
  const [cancellationAlert, setCancellationAlert] = useState<CancellationDetail | null>(null);
  const [otpReminderAlert, setOtpReminderAlert] = useState<{ bookingId: string; count: number } | null>(null);
  const cancellationBookingRef = useRef<string | null>(null);
  const cancellationQueueRef = useRef<CancellationDetail[]>([]);
  const cancellationAudioRef = useRef<HTMLAudioElement | null>(null);
  const cancellationTimeoutRef = useRef<number | null>(null);
  const notificationWarningShownRef = useRef(false);
  const androidPermissionFlowRef = useRef({
    running: false,
    runtimeRequested: false,
    completed: false,
  });



  // Account switch: reset per-session launch flow and clear the previous account's setup state.
  const lastUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const uid = session?.user?.id ?? null;
    if (lastUserIdRef.current && lastUserIdRef.current !== uid) {
      try { clearAccountSetupState(window.localStorage, lastUserIdRef.current); } catch { /* ignore */ }
      androidPermissionFlowRef.current = { running: false, runtimeRequested: false, completed: false };
      overlayDeclinedRef.current = false;
    }
    lastUserIdRef.current = uid;
  }, [session?.user?.id]);

  const checkAndroidSettingsPermissions = useCallback(async ({ allowHide }: { allowHide: boolean }) => {
    const userId = session?.user?.id;
    if (!userId || !Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
      setShowPermissionOnboarding(false);
      setPermissionCheckLoading(false);
      return;
    }

    setPermissionCheckLoading(true);
    try {
      const [notif, overlay, battery, channel] = await Promise.all([checkNotificationPermission(), checkOverlayState(), checkBatteryState(), checkBookingChannel()]);
      const batteryMissing = battery.status !== "granted" && battery.status !== "not_required";
      setShowBatteryWarning(shouldShowBatteryPrompt({ missing: batteryMissing, userId, store: window.localStorage }));

      console.log(`[Permissions] onboarding check notifications=${notif.status} overlay=${overlay.status} battery=${battery.status}`);

      // Real status every time. Alerts + booking channel required; popups optional once the
      // worker taps "Continue with notifications" (memory-only for this session).
      if (isSetupBlockingV2({ notifications: notif.status, overlay: overlay.status, channel, overlayDeclined: overlayDeclinedRef.current })) {
        setShowPermissionOnboarding(true);
      } else if (allowHide) {
        setShowPermissionOnboarding(false);
      }
    } catch (error) {
      console.error("[Permissions] onboarding permission check failed", error);
    } finally {
      setPermissionCheckLoading(false);
    }
  }, [session?.user?.id]);

  // OTA: confirm this start succeeded (clears the pending marker / records a native rollback).
  // Bundle checks run only when delivery is switched on, and only at a safe moment (see below).
  useEffect(() => {
    logAppHealth("app_mounted");
    if (Capacitor.isNativePlatform()) void markOtaBootSuccess();
  }, []);

  // Android app-launch permissions. Only runtime prompts open automatically.
  // Settings-based permissions (overlay/battery) are handled by PermissionOnboarding
  // so workers explicitly tap Enable and understand what Android Settings screen opened.
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
      return;
    }

    let cancelled = false;

    const runStartupPermissionFlow = async () => {
      const userId = session?.user?.id;
      if (!userId) return;
      const flow = androidPermissionFlowRef.current;
      if (cancelled || flow.running || flow.completed) return;

      flow.running = true;
      try {
        console.log("[Permissions] Android app-launch flow started");
        if (!flow.runtimeRequested) {
          console.log("[Permissions] notification permission requested");
          // Only prompts when Android can still show it; blocked state is handled on the setup screen.
          await requestNotificationPermission();
          flow.runtimeRequested = true;
        }

        const overlay = await checkOverlayState();
        console.log(`[Permissions] opening overlay settings deferred to onboarding: ${overlay.status}`);

        const battery = await checkBatteryState();
        console.log(`[Permissions] opening battery optimization settings deferred to onboarding: ${battery.status}`);

        if (!cancelled && (
          (overlay.status !== "granted" && overlay.status !== "not_required") ||
          (battery.status !== "granted" && battery.status !== "not_required")
        )) {
          await checkAndroidSettingsPermissions({ allowHide: false });
        }

        flow.completed = true;
        console.log("[Permissions] Android app-launch flow completed");
      } finally {
        flow.running = false;
      }
    };

    runStartupPermissionFlow()
      .then(() => undefined)
      .catch((error) => {
        if (!cancelled) console.error("[Permissions] Android app-launch permission flow failed", error);
      });

    const resumed = createDeferredResume(() => {
        runStartupPermissionFlow().catch((error) => {
          if (!cancelled) console.error("[Permissions] Android resumed permission flow failed", error);
        });
    }, 700);
    const appStateSub = CapApp.addListener("appStateChange", ({ isActive }) => {
      if (cancelled) return;
      if (isActive) resumed.schedule();
      else resumed.cancel();
    });

    return () => {
      cancelled = true;
      resumed.cancel();
      appStateSub.then((sub) => sub.remove());
    };
  }, [checkAndroidSettingsPermissions, session?.user?.id]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || !Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
      setShowPermissionOnboarding(false);
      setPermissionCheckLoading(false);
      return;
    }

    checkAndroidSettingsPermissions({ allowHide: false });

    const resumed = createDeferredResume(() => {
      void checkAndroidSettingsPermissions({ allowHide: true });
    }, 700);
    const appStateSub = CapApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) resumed.schedule();
      else resumed.cancel();
    });

    return () => {
      resumed.cancel();
      appStateSub.then((sub) => sub.remove());
    };
  }, [checkAndroidSettingsPermissions, session?.user?.id]);

  // Active booking state remains shared by update and critical-operation safety.
  const { activeJob: trackedJob, checked: activeJobChecked } = useActiveJob(workerAccountId);
  useEffect(() => {
    const accepted = (event: Event) => {
      const detail = (event as CustomEvent<{ bookingId?: string; booking_id?: string }>).detail;
      const id = detail?.bookingId ?? detail?.booking_id;
      if (id && id !== trackedJob?.id) holdConfirmedAcceptance(id);
    };
    const ended = (event: Event) => {
      const id = (event as CustomEvent<{ bookingId?: string }>).detail?.bookingId;
      if (id) resolveConfirmedAcceptance(id);
    };
    window.addEventListener("bookingAccepted", accepted);
    for (const name of ["bookingCompleted", "bookingCancellationConfirmed", "bookingReassigned"]) window.addEventListener(name, ended);
    return () => {
      window.removeEventListener("bookingAccepted", accepted);
      for (const name of ["bookingCompleted", "bookingCancellationConfirmed", "bookingReassigned"]) window.removeEventListener(name, ended);
    };
  }, [trackedJob?.id]);
  // Single centralized update decision (Admin Panel builds; deferred during any active work).
  const bookingOfferVisible = useBookingOfferVisible();
  const bookingLoaded = !authLoading && (!session?.user?.id || activeJobChecked);
  const update = useUpdateDecision(trackedJob?.status, bookingOfferVisible, { bookingLoaded, pathname: currentPath });
  useEffect(() => {
    if (trackedJob?.id) resolveConfirmedAcceptance(trackedJob.id);
  }, [trackedJob?.id, update.operationCount]);
  useEffect(() => {
    setWorkState({ bookingLoaded, activeBookingStatus: trackedJob?.status ?? null, offerVisible: bookingOfferVisible, pathname: currentPath });
  }, [bookingLoaded, trackedJob?.status, bookingOfferVisible, currentPath]);
  // OTA (off by default): try only when the worker is idle; re-check happens inside the cycle.
  const otaSafeNow = isSafeToInterrupt({ bookingLoaded, activeBookingStatus: trackedJob?.status, offerVisible: bookingOfferVisible, pathname: currentPath });
  useEffect(() => {
    if (!OTA_DELIVERY_ENABLED || !otaSafeNow || !Capacitor.isNativePlatform()) return;
    const t = setTimeout(() => { void runOtaCycle(getWorkState); }, 5000);
    return () => clearTimeout(t);
  }, [otaSafeNow]);
  // Initialize native push notifications when we have a session.
  useEffect(() => {
    const userId = workerAccountId;
    if (!userId) return;
    if (!Capacitor.isNativePlatform()) return;
    console.log("🔔 Initializing native push");
    let cancelled = false;
    // Never let a push setup failure become an unhandled rejection.
    Promise.resolve()
      .then(() => { if (!cancelled) return initNativePush(userId); })
      .catch((e) => console.warn("initNativePush failed", e instanceof Error ? e.message : e));
    // Foreground booking-alert routing + push_received ACK.
    // (Previously never initialized, so foreground FCM booking payloads were dropped.)
    import("@/lib/fcm")
      .then(({ initFCM }) => { if (!cancelled) return initFCM(userId); })
      .catch((e) => console.warn("initFCM failed", e));
    return () => { cancelled = true; stopAllPushListeners(); };
  }, [workerAccountId, operational.data?.worker_id]);


  // Handle deep links for booking acceptance
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    
    const sub = CapApp.addListener('appUrlOpen', async (data) => {
      try {
        // Block deep-link actions if worker is blocked
        if (worker?.is_blocked) {
          console.log('🚫 Deep link blocked: worker is blocked');
          return;
        }
        const url = new URL(data.url);
          if (url.protocol === 'didinow:' && url.hostname === 'accept') {
            const bookingId = url.searchParams.get('bookingId') || '';
            if (bookingId) {
              console.log('🔗 Deep link accept for bookingId:', bookingId);
              // Same single-flight claim as the pop-up and the in-app card.
              if (!(await claimDeviceAcceptance(bookingId))) return;
              sonnerToast.message(displayText('Accepting booking…'));
              const current = getCurrentAlert();
              const original = current?.bookingId === bookingId ? current : null;
              const result = await tryAccept(bookingId, undefined, original?.timeoutAt, original?.bookingRequestId).catch(() => ({ success: false, error: 'network' } as const));
              const outcome = classifyAcceptResult(result);
              await releaseDeviceAcceptance(bookingId, outcome === 'won');
              if (outcome === 'closed') {
                invalidateOffer(bookingId);
                window.dispatchEvent(new CustomEvent('bookingAcceptanceClosed', { detail: { bookingId } }));
                sonnerToast.error(result.error);
              } else if (outcome === 'gone') {
                invalidateOffer(bookingId);
                sonnerToast.error(acceptMessage(result.error));
                console.warn('Booking accept failed:', result.error);
              } else if (outcome === 'retry') {
                sonnerToast.error(acceptMessage(result.error));
                // Offer left open — the worker can tap Accept again while it is valid.
                console.warn('Booking accept failed (retryable):', result.error);
              } else {
                markAcceptedByMe(bookingId);
                // Recovery of a previously committed win must refresh Home too.
                window.dispatchEvent(new CustomEvent('bookingAccepted', { detail: { bookingId } }));
              }
            }
          }
      } catch (e) {
        console.error('appUrlOpen parse error', e);
      }
    });
    return () => { sub.then(s => s.remove()); };
  }, [worker?.is_blocked]);

  const closeCancellationPopup = useCallback(() => {
    if (cancellationTimeoutRef.current) {
      window.clearTimeout(cancellationTimeoutRef.current);
      cancellationTimeoutRef.current = null;
    }
    stopCancellationVoice();
    const next = cancellationQueueRef.current.shift() ?? null;
    cancellationBookingRef.current = next?.bookingId ?? null;
    setCancellationAlert(next);
    if (next) startCancellationVoice();
  }, []);

  const forceStopCancellationAlert = useCallback(() => {
    if (cancellationTimeoutRef.current) {
      window.clearTimeout(cancellationTimeoutRef.current);
      cancellationTimeoutRef.current = null;
    }
    if (cancellationAudioRef.current) {
      cancellationAudioRef.current.pause();
      cancellationAudioRef.current.currentTime = 0;
      cancellationAudioRef.current = null;
    }
    stopCancellationVoice();
    cancellationQueueRef.current = [];
    cancellationBookingRef.current = null;
    setCancellationAlert(null);
  }, []);

  const showCancellationAlert = useCallback(async (detail: CancellationDetail) => {
    // Only suppress web presentation when the verified native presenter handles this booking.
    const scope = captureStartupScope(session?.user?.id);
    const handled = await presentNativeCancellation(detail.bookingId);
    if (!scope.current() || handled) return;
    if (cancellationBookingRef.current) {
      if (cancellationBookingRef.current !== detail.bookingId && !cancellationQueueRef.current.some(item => item.cancellationEventId === detail.cancellationEventId)) cancellationQueueRef.current.push(detail);
      return;
    }
    cancellationBookingRef.current = detail.bookingId;
    setCancellationAlert((prev) => (prev && prev.bookingId === detail.bookingId ? prev : detail));
    if (cancellationTimeoutRef.current) window.clearTimeout(cancellationTimeoutRef.current);
    startCancellationVoice();
    // Keep visible until the worker acknowledges it.
  }, [closeCancellationPopup, session?.user?.id]);

  useEffect(() => {
    const onBookingCancelled = (event: Event) => {
      const detail = (event as CustomEvent<CancellationDetail>).detail;
      if (detail?.bookingId) showCancellationAlert(detail);
    };
    const onBookingAccepted = (event: Event) => {
      const id = (event as CustomEvent<{ bookingId?: string }>).detail?.bookingId;
      // A delayed Accept confirmation for the cancelled booking must not hide its cancellation.
      if (id && id !== cancellationBookingRef.current) forceStopCancellationAlert();
    };
    const uninstall = installCancellationHandling();
    window.addEventListener(CANCELLATION_CONFIRMED_EVENT, onBookingCancelled);
    window.addEventListener("bookingAccepted", onBookingAccepted);
    return () => {
      uninstall();
      window.removeEventListener(CANCELLATION_CONFIRMED_EVENT, onBookingCancelled);
      window.removeEventListener("bookingAccepted", onBookingAccepted);
      forceStopCancellationAlert();
    };
  }, [showCancellationAlert, forceStopCancellationAlert]);

  // OTP completion reminder escalation (60 min after accept, every 10 min).
  const { pendingBookings: otpPendingBookings } = useOtpReminderEscalation(workerAccountId);
  useEffect(() => {
    const onOtpReminder = (event: Event) => {
      const detail = (event as CustomEvent)?.detail || {};
      const bookingId = detail.bookingId as string | undefined;
      const count = (detail.count as number | undefined) ?? 1;
      if (!bookingId) return;
      setOtpReminderAlert({ bookingId, count });
      startOtpReminderVoice();
    };
    window.addEventListener("otpReminderAlert", onOtpReminder);
    const onStartAlarm = () => { stopOtpReminderVoice(); setOtpReminderAlert(null); };
    window.addEventListener("startOtpAlarmPending", onStartAlarm);
    return () => {
      window.removeEventListener("otpReminderAlert", onOtpReminder);
      window.removeEventListener("startOtpAlarmPending", onStartAlarm);
      stopOtpReminderVoice();
    };
  }, []);

  const closeOtpReminder = useCallback(
    (acknowledgedVia: "ok" | "enter_otp" | "auto_open") => {
      const current = otpReminderAlert;
      stopOtpReminderVoice();
      setOtpReminderAlert(null);
      if (current?.bookingId) {
        void logOtpReminderEvent(current.bookingId, "otp_reminder_acknowledged", {
          via: acknowledgedVia,
          count: current.count,
        });
      }
      // Reminder #1 (count=1): OK just closes.
      // Reminder #2 (count=2): OK also navigates to the OTP screen.
      // Reminder #3+ (count>=3): auto-opens after the voice finishes.
      const shouldNavigate =
        acknowledgedVia !== "ok" || (current?.count ?? 0) >= 2;
      if (shouldNavigate && current?.bookingId) {
        window.location.assign(`/complete-booking/${current.bookingId}?focusOtp=1`);
      }
    },
    [otpReminderAlert]
  );

  // Reminder #3+: auto-open the OTP screen once the voice finishes (~13s).
  useEffect(() => {
    if (!otpReminderAlert || otpReminderAlert.count < 3) return;
    const t = window.setTimeout(() => {
      closeOtpReminder("auto_open");
    }, 13000);
    return () => window.clearTimeout(t);
  }, [otpReminderAlert, closeOtpReminder]);

  // Listen for push notification messages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "BOOKING_ALERT" && event.data?.bookingId) {
        console.log("Received BOOKING_ALERT message:", event.data.bookingId);
        // The booking alert modal will be triggered by the existing useBookingAlerts hook
        // which listens to the bookings table and shows the modal automatically
      } else if (event.data?.type === "BOOKING_CANCELLED") {
        handleCancellationSignal(event.data?.bookingId || event.data?.booking_id, "postMessage");
      } else if (event.data?.type === "BOOKING_REASSIGNED") {
        import("@/lib/bookingReassign").then(({ handleBookingReassigned }) =>
          handleBookingReassigned(event.data?.bookingId || event.data?.booking_id, "postMessage")
        );
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  // If worker is blocked, show blocked screen (after loading completes)
  if (!workerLoading && session?.user?.id && worker?.is_blocked === true) {
    return (
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <WorkerBlocked reason={worker?.blocked_reason} />
      </TooltipProvider>
    );
  }

  if (session?.user?.id && permissionCheckLoading && !showPermissionOnboarding) {
    return (
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="text-center space-y-4">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
            <p className="text-muted-foreground">Checking permissions...</p>
          </div>
        </div>
      </TooltipProvider>
    );
  }

  if (session?.user?.id && showPermissionOnboarding) {
    return (
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <PermissionOnboarding
          onComplete={() => checkAndroidSettingsPermissions({ allowHide: true })}
          onContinueWithoutPopups={() => { overlayDeclinedRef.current = true; checkAndroidSettingsPermissions({ allowHide: true }); }}
        />
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <Toaster />
      <Sonner />
      {update.mode === "force" && !bookingOfferVisible && !cancellationAlert && !otpReminderAlert &&
        <ForceUpdateScreen key={update.sessionEpoch} installedBuild={update.installedBuild} minBuild={update.answer?.minBuild ?? null}
          storeUrl={update.answer?.storeUrl} onDismiss={update.dismissForce} />}
      {update.mode === "force_deferred" && !bookingOfferVisible && <UpdateAfterJobBanner />}
      <SoftUpdateSheet open={update.mode === "soft" && !bookingOfferVisible} onLater={update.later} storeUrl={update.answer?.storeUrl} />
      {showBatteryWarning && session?.user?.id && (
        <div className="fixed inset-0 z-[90]">
          <BatteryOnboarding
            onFixNow={async () => {
              // Opening Settings is not success: the real setting is re-checked when the worker returns.
              await requestBatteryExemption();
            }}
            onContinue={() => {
              try { snoozeBattery(window.localStorage, session.user.id); } catch { /* ignore */ }
              setShowBatteryWarning(false);
            }}
          />
        </div>
      )}
      {cancellationAlert && <CancellationAlert detail={cancellationAlert} onClose={closeCancellationPopup} />}
      {otpReminderAlert && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-background/95 p-5 animate-fade-in">
          <div className="w-full max-w-sm rounded-xl border border-border bg-card p-7 text-center shadow-2xl">
            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-foreground">⚠ OTP Pending</h2>
            <p className="mt-3 text-base text-foreground">
              This booking was accepted more than 60 minutes ago and the customer OTP has not been entered.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Please collect the OTP from the customer and complete the booking.
            </p>
            <button
              className="mt-7 w-full rounded-xl bg-primary py-4 text-lg font-bold text-primary-foreground active:scale-[0.98] transition-transform"
              onClick={() => closeOtpReminder("enter_otp")}
            >
              Enter OTP Now
            </button>
            <button
              className="mt-3 w-full rounded-xl border border-border bg-card py-3 text-base font-semibold text-foreground active:scale-[0.98] transition-transform"
              onClick={() => closeOtpReminder("ok")}
            >
              OK
            </button>
          </div>
        </div>
      )}
      <BrowserRouter useTransitions={false}>
        <NativeNavigationHandler />
        <RoutePathReporter onPath={setCurrentPath} />
        <StartOtpReminderManager userId={workerAccountId} />
        <OtpPendingBanner bookings={otpPendingBookings} />
        <Suspense fallback={<StartupSplash />}>
        <Routes>
          <Route path="/auth" element={<PublicAuthRoute><Auth /></PublicAuthRoute>} />
          <Route path="/otp-verify" element={<OtpVerify />} />
          <Route path="/bank-onboarding" element={<ProtectedRoute><BankOnboarding /></ProtectedRoute>} />
          <Route path="/home" element={<ProtectedRoute showNav={true}><Home /></ProtectedRoute>} />
          <Route path="/bookings" element={<ProtectedRoute showNav={true}><Bookings /></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute showNav={true}><Profile /></ProtectedRoute>} />
          <Route path="/score-history" element={<ProtectedRoute><ScoreHistory /></ProtectedRoute>} />
          <Route path="/service-pricing" element={<ProtectedRoute><ServicePricing /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/troubleshoot" element={<ProtectedRoute><Troubleshoot /></ProtectedRoute>} />
          <Route path="/availability" element={<ProtectedRoute><Availability /></ProtectedRoute>} />
          <Route path="/verify-push" element={<ProtectedRoute><VerifyPush /></ProtectedRoute>} />
          <Route path="/dev-cache-reset" element={<ProtectedRoute><DevCacheReset /></ProtectedRoute>} />
          <Route path="/earnings" element={<ProtectedRoute><Earnings /></ProtectedRoute>} />
          <Route path="/earnings/payouts" element={<ProtectedRoute><Earnings historyOnly /></ProtectedRoute>} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms-of-service" element={<TermsOfService />} />
          <Route path="/contact-support" element={<ProtectedRoute><ContactSupport /></ProtectedRoute>} />
          <Route path="/customer-reviews" element={<ProtectedRoute><CustomerReviews /></ProtectedRoute>} />
          {/* WORKER_REVIEW_ADMIN_ROUTES_BEGIN */}
          <Route path="/admin-upload-qr" element={<AdminDiagnosticGate><AdminUploadQr /></AdminDiagnosticGate>} />
          <Route path="/admin-token-health" element={<AdminDiagnosticGate><AdminTokenHealth /></AdminDiagnosticGate>} />
          <Route path="/admin-priority-shadow" element={<AdminDiagnosticGate><AdminPriorityShadow /></AdminDiagnosticGate>} />
          <Route path="/admin-dispatch-telemetry" element={<AdminDiagnosticGate><AdminDispatchTelemetry /></AdminDiagnosticGate>} />
          {/* WORKER_REVIEW_ADMIN_ROUTES_END */}
          <Route path="/auth-debug" element={<ProtectedRoute><AuthDebug /></ProtectedRoute>} />
          <Route path="/support-diagnostics" element={<ProtectedRoute><AuthDebug /></ProtectedRoute>} />
          <Route path="/device-readiness" element={<ProtectedRoute><DeviceReadiness /></ProtectedRoute>} />
          <Route path="/booking-diagnostics" element={<ProtectedRoute><BookingDiagnostics /></ProtectedRoute>} />
          <Route path="/diagnostics" element={<ProtectedRoute><BookingDiagnostics /></ProtectedRoute>} />
          <Route path="/complete-booking/:bookingId" element={<ProtectedRoute><CompleteBooking /></ProtectedRoute>} />
          <Route path="/reconnect" element={<ProtectedRoute><ReconnectReminder /></ProtectedRoute>} />
          <Route path="/start-booking/:bookingId" element={<ProtectedRoute><StartBooking /></ProtectedRoute>} />
          <Route path="/account-details" element={<ProtectedRoute><AccountDetails /></ProtectedRoute>} />
          <Route path="/test-booking" element={<ProtectedRoute><TestBooking /></ProtectedRoute>} />
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </TooltipProvider>
  );
}

// WORKER_REVIEW_APP_IMPORT_BEGIN
const SmartPayoutCandidate = lazyPage(() => import("./pages/SmartPayoutCandidate"));
// WORKER_REVIEW_APP_IMPORT_END

const App = () => {
  // WORKER_REVIEW_APP_GATE_BEGIN
  // Dedicated build mode: no AuthProvider, real booking runtime or financial API mounts.
  if (import.meta.env.MODE === "smart-payout-candidate") {
    return <QueryClientProvider client={queryClient}><Suspense fallback={<StartupSplash />}><SmartPayoutCandidate /></Suspense></QueryClientProvider>;
  }
  // WORKER_REVIEW_APP_GATE_END
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppInner />
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
