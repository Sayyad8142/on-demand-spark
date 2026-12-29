import { mustStartFirst } from "@/lib/startOtp";
import { closingOtpRefusal } from "@/lib/closingOtpAttempts";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Check,
  Loader2,
  AlertCircle,
  ArrowLeft,
  KeyRound,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { otpV2ErrorMessage, isOtpV2ClientEnabled, resolveOtpMode, V2_OTP_LENGTH, LEGACY_OTP_LENGTH } from "@/lib/otpV2";
import { mapPayoutStatus, type PayoutDisplayState } from "@/lib/payoutDisplay";
import { PayoutStatusBadge } from "@/components/payouts/PayoutStatusBadge";
import { decideCompletion, TERMINAL_CODES, RETRYABLE_CODES } from "@/lib/otpCompletionFlow";
import { useOtpAttemptPolicy } from "@/hooks/useOtpAttemptPolicy";
import { OtpLockoutNotice } from "@/components/OtpLockoutNotice";
import { boundedRead } from "@/lib/requestTimeout";
import { displayRead } from '@/lib/displayRead';
import { useAuth } from '@/contexts/AuthContext';

interface PayoutSummary {
  payout_amount: number;
  platform_fee: number;
  gross_amount: number;
  status: string;
  method?: string | null;
  payout_method?: string | null;
  completed_at?: string | null;
  paid_at?: string | null;
}

const formatTime = (iso?: string | null) => {
  try {
    const d = iso ? new Date(iso) : new Date();
    return d.toLocaleTimeString(displayLocale(), { hour: "numeric", minute: "2-digit", hour12: true });
  } catch {
    return "";
  }
};

const resolvePayoutMethod = (p: PayoutSummary | null): "UPI Transfer" | "Bank Transfer" => {
  const raw = (p?.method ?? p?.payout_method ?? "cashfree_imps").toString().toLowerCase();
  // Explicit legacy values remain readable on historical receipts; new/unknown
  // payouts never default to UPI under the Cashfree IMPS-only policy.
  if (raw.includes("upi") || raw.includes("razorpay")) return "UPI Transfer";
  return "Bank Transfer";
};

/** Receipt status: Paid only when the server confirms it (status paid + paid_at). */
const receiptPayoutState = (p: PayoutSummary | null): PayoutDisplayState =>
  p ? mapPayoutStatus(p.status, p.paid_at) : "earned";

// Lightweight haptics using navigator.vibrate (works in Capacitor WebView on Android)
const haptic = {
  success: () => {
    try { navigator.vibrate?.([30]); } catch { return undefined; }
  },
  error: () => {
    try { navigator.vibrate?.([60, 50, 60]); } catch { return undefined; }
  },
};

// Simple analytics tracker — logs to console + posts to a booking_events row when possible.
// Non-blocking; never throws.
const trackEvent = (
  event:
    | "otp_submit_attempt"
    | "otp_wrong"
    | "otp_refused"
    | "otp_success"
    | "otp_network_error"
    | "otp_retry_click"
    | "otp_timeout_warning"
    | "otp_call_customer",
  bookingId: string,
  meta: Record<string, unknown> = {},
) => {
  try {
    console.log(`[analytics] ${event}`, { bookingId, ...meta });
    // Best-effort persistence — ignored if table policy blocks
    supabase.from("booking_events").insert({
      booking_id: bookingId,
      type: `worker_${event}`,
      meta: { ...meta, ts: new Date().toISOString() },
    } as never).then(() => {}, () => {});
  } catch {
    // swallow
  }
};

type ErrorKind = "validation" | "wrong_otp" | "payment" | "network" | "timeout" | "other" | null;

const TIMEOUT_WARNING_MS = 12_000;

const normalizeOtpTo = (value: unknown, len: number) => String(value ?? "").replace(/\D/g, "").trim().slice(0, len);

const logOtpDebug = (label: string, payload: Record<string, unknown>) => {
  try {
    // Temporary production-safe OTP diagnostics for the Worker App completion flow.
    console.log(`[OTP_DEBUG] ${label}`, payload);
  } catch { return undefined; }
};

export default function CompleteBooking() {
  const { session } = useAuth();
  const accountId = session?.user?.id;
  const [guardReady, setGuardReady] = useState(false);
  const [guardFailed, setGuardFailed] = useState(false);
  const [guardAttempt, setGuardAttempt] = useState(0);
  useWorkerLanguage();
  const { bookingId = "" } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();
  const attempts = useOtpAttemptPolicy(bookingId, "end");
  const blockedRef = useRef(attempts.blocked);
  blockedRef.current = attempts.blocked;

  const [otp, setOtp] = useState("");
  // Code length shown on screen only: four for both V2 and legacy (live gateway contract).
  // The server still decides which completion path is allowed.
  const [otpLength, setOtpLength] = useState<number>(LEGACY_OTP_LENGTH);
  const normalizeOtp = (value: unknown) => normalizeOtpTo(value, otpLength);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<ErrorKind>(null);
  const [shake, setShake] = useState(false);
  const [success, setSuccess] = useState(false);
  const [payout, setPayout] = useState<PayoutSummary | null>(null);
  const [bookingMeta, setBookingMeta] = useState<{
    flat_no?: string;
    service_type?: string;
    cust_phone?: string;
  } | null>(null);
  const [showSlowWarning, setShowSlowWarning] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [completedAt, setCompletedAt] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(3);

  const submitLockRef = useRef(false);
  const otpRef = useRef("");
  const otpContainerRef = useRef<HTMLDivElement | null>(null);
  const slowTimerRef = useRef<number | null>(null);
  const autoVerifyTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (attempts.blocked && autoVerifyTimerRef.current) {
      window.clearTimeout(autoVerifyTimerRef.current);
      autoVerifyTimerRef.current = null;
    }
  }, [attempts.blocked]);
  const debugMode = (() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.has("otpDebug") || localStorage.getItem("otp_debug") === "1";
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    const ended = (event: Event) => {
      if ((event as CustomEvent<{ bookingId?: string }>).detail?.bookingId === bookingId) navigate("/home", { replace: true });
    };
    window.addEventListener("bookingCancellationConfirmed", ended);
    return () => window.removeEventListener("bookingCancellationConfirmed", ended);
  }, [bookingId, navigate]);

  // Fetch booking meta (flat / service / phone) for header chips + Call button
  useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;
    setGuardReady(false); setGuardFailed(false);
    (async () => {
      try {
      const { data, error: readError } = await displayRead(() => supabase
        .from("bookings")
        .select("flat_no, service_type, cust_phone, status, start_otp_required")
        .eq("id", bookingId)
        .maybeSingle(), accountId);
      if (cancelled || !attempts.isCurrent()) return;
      if (readError || !data) throw new Error('Booking read unavailable');
      if (data.status === "cancelled") { navigate("/home", { replace: true }); return; }
      // Start OTP bookings must be started first (server also refuses).
      if (mustStartFirst(data.start_otp_required, data.status)) {
        navigate(`/start-booking/${bookingId}`, { replace: true });
        return;
      }
      setBookingMeta({ flat_no: data.flat_no, service_type: data.service_type, cust_phone: data.cust_phone });
      setGuardReady(true);
      } catch { if (!cancelled && attempts.isCurrent()) setGuardFailed(true); }
    })();
    return () => { cancelled = true; };
  }, [bookingId, navigate, accountId, guardAttempt]);

  useEffect(() => {
    if (!bookingId || !isOtpV2ClientEnabled()) return;
    let cancelled = false;
    resolveOtpMode(bookingId).then((m) => {
      if (!cancelled) setOtpLength(m === "v2" ? V2_OTP_LENGTH : LEGACY_OTP_LENGTH);
    });
    return () => { cancelled = true; };
  }, [bookingId]);

  // Auto-focus first OTP slot so numeric keyboard opens
  useEffect(() => {
    const t = setTimeout(() => {
      const input = otpContainerRef.current?.querySelector<HTMLInputElement>("input");
      input?.focus();
    }, 250);
    return () => clearTimeout(t);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (slowTimerRef.current) window.clearTimeout(slowTimerRef.current);
      if (autoVerifyTimerRef.current) window.clearTimeout(autoVerifyTimerRef.current);
    };
  }, []);

  // Capture local completion time once success flips on (fallback if backend doesn't send it)
  useEffect(() => {
    if (success && !completedAt) {
      setCompletedAt(payout?.completed_at ?? payout?.paid_at ?? new Date().toISOString());
    }
  }, [success, payout, completedAt]);

  // Auto-navigate to Home 3 seconds after success
  useEffect(() => {
    if (!success) return;
    setCountdown(3);
    const interval = window.setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          window.clearInterval(interval);
          window.dispatchEvent(new CustomEvent("bookingCompleted", { detail: { bookingId } }));
          navigate("/home", { replace: true });
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [success, bookingId, navigate]);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const handleWrongOtp = (msg: string, attemptedOtp = otpRef.current) => {
    haptic.error();
    setError(msg);
    setErrorKind("wrong_otp");
    triggerShake();
    trackEvent("otp_wrong", bookingId, { entered_length: normalizeOtp(attemptedOtp).length });
    // Clear OTP after 500ms (let user see what they typed + shake)
    setTimeout(() => {
      otpRef.current = "";
      setOtp("");
    }, 500);
  };

  const startSlowTimer = () => {
    if (slowTimerRef.current) window.clearTimeout(slowTimerRef.current);
    setShowSlowWarning(false);
    slowTimerRef.current = window.setTimeout(() => {
      setShowSlowWarning(true);
      trackEvent("otp_timeout_warning", bookingId);
    }, TIMEOUT_WARNING_MS);
  };

  const stopSlowTimer = () => {
    if (slowTimerRef.current) {
      window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    setShowSlowWarning(false);
  };

  const handleSubmit = async (isRetry = false, submittedOtp?: string) => {
    if (!guardReady || submitLockRef.current || loading || blockedRef.current || !attempts.isCurrent()) return;
    const enteredOtp = normalizeOtp(submittedOtp ?? otpRef.current ?? otp);
    // Security: never log OTP values — lengths only.
    logOtpDebug("submit", {
      bookingId,
      length: enteredOtp.length,
      isRetry,
    });

    if (enteredOtp.length !== otpLength) {
      setError(`Please enter the complete ${otpLength}-digit OTP`);
      setErrorKind("validation");
      triggerShake();
      return;
    }

    if (isRetry) trackEvent("otp_retry_click", bookingId);
    trackEvent("otp_submit_attempt", bookingId, { is_retry: isRetry });

    submitLockRef.current = true;
    setLoading(true);
    setError(null);
    setErrorKind(null);
    startSlowTimer();

    try {
      // ── OTP V2 gateway first (when the V2 client is enabled) ──
      // Legacy completion is allowed only when THIS gateway answer is
      // LEGACY_BOOKING (or when the V2 client is switched off entirely).
      const decision = await decideCompletion(bookingId, enteredOtp);
      if (!attempts.isCurrent()) return;
      if (decision.path === "v2_completed") {
        haptic.success();
        setSuccess(true);
        trackEvent("otp_success", bookingId, { gateway: "v2", idempotent: decision.idempotent });
        // V2 gateway does not return payout details — fetch the existing
        // payout read-only for the earnings display. Never initiate one here.
        const { data: payoutRow } = await supabase
          .from("worker_payouts")
          .select("payout_amount, platform_fee, gross_amount, status, payout_method, paid_at")
          .eq("booking_id", bookingId)
          .maybeSingle();
        if (payoutRow) setPayout(payoutRow as PayoutSummary);
        return;
      }
      if (decision.path === "v2_error") {
        stopSlowTimer();
        haptic.error();
        if (decision.code === "INCORRECT_OTP") {
          handleWrongOtp(decision.message || otpV2ErrorMessage(decision.code), enteredOtp);
        } else if (TERMINAL_CODES.includes(decision.code)) {
          setError(otpV2ErrorMessage(decision.code));
          setErrorKind("other");
          window.dispatchEvent(new CustomEvent("bookingReassigned", { detail: { bookingId } }));
          setTimeout(() => navigate("/home", { replace: true }), 1800);
        } else if (RETRYABLE_CODES.includes(decision.code)) {
          setError(otpV2ErrorMessage(decision.code, decision.message));
          setErrorKind("network");
          trackEvent("otp_network_error", bookingId, { gateway: "v2", code: decision.code });
        } else {
          // START_NOT_VERIFIED, LOCKED, LIFETIME_LOCKED, UNAUTHORIZED,
          // CREDENTIAL_INVALID, INVALID_STATUS, … — shown, never retried as legacy.
          setError(otpV2ErrorMessage(decision.code, decision.message));
          setErrorKind("other");
        }
        setLoading(false);
        return;
      }

      // ── Legacy completion flow (pre-V2 bookings) ──
      const { data, error: fnError } = await boundedRead(signal => supabase.functions.invoke("complete-booking-with-otp", {
        body: { booking_id: bookingId, otp: enteredOtp, ...(attempts.supported ? { request_id: attempts.getRequestId() } : {}) },
        signal,
      }), undefined, 15_000);
      if (!attempts.isCurrent()) return;
      logOtpDebug("function_response", {
        bookingId,
        cleanedOtpLength: enteredOtp.length,
        hasError: !!fnError,
        // Response body intentionally not logged (may carry booking secrets).
        errorMessage: fnError?.message,
      });

      // Try to extract the real backend error message even when invoke surfaces a generic non-2xx.
      // supabase-js attaches the response on fnError.context (a Response). We read its body if possible.
      let backendMessage: string | null = null;
      let backendPayload: Record<string, unknown> | null = null;
      if (fnError) {
        try {
          const ctx = (fnError as { context?: Response }).context;
          if (ctx && typeof ctx.json === "function") {
            const parsed = await ctx.clone().json().catch(() => null);
            backendPayload = parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : null;
          }
          if (!backendPayload && ctx && typeof ctx.text === "function") {
            const txt = await ctx.clone().text().catch(() => "");
            if (txt) {
              try {
                const parsed = JSON.parse(txt);
                backendPayload = parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : null;
              } catch { backendMessage = txt; }
            }
          }
          if (backendPayload?.error) backendMessage = String(backendPayload.error);
        } catch {
          // ignore — fall back to fnError.message
        }
        const errorBody = backendMessage || fnError.message || "Something went wrong";
        const isPaymentRequired = backendPayload?.payment_required === true;

        attempts.observe(backendPayload);
        if (backendPayload?.code && !["VERIFY_UNAVAILABLE", "UNAUTHORIZED"].includes(String(backendPayload.code))) attempts.settled();
        const refusal = closingOtpRefusal(backendPayload);
        if (refusal?.kind === "wrong") {
          handleWrongOtp(refusal.message, enteredOtp);
        } else if (refusal) {
          // Server attempt protection (lock, too fast, reassigned/closed): shown as-is.
          haptic.error();
          setError(refusal.message);
          setErrorKind("other");
          trackEvent("otp_refused", bookingId, { kind: refusal.kind });
        } else if (errorBody.includes("already completed")) {
          haptic.success();
          setSuccess(true);
          trackEvent("otp_success", bookingId, { already_completed: true });
          if (data?.payout || backendPayload?.payout) setPayout(data?.payout ?? backendPayload?.payout as PayoutSummary);
        } else if (errorBody.includes("Invalid OTP")) {
          handleWrongOtp("Wrong OTP. Please ask the customer for the correct code.", enteredOtp);
        } else if (
          isPaymentRequired ||
          errorBody.includes("Payment not collected") ||
          errorBody.includes("Payment not completed")
        ) {
          haptic.error();
          setError("Please collect payment before completing this job.");
          setErrorKind("payment");
        } else {
          haptic.error();
          setError(errorBody);
          setErrorKind("other");
        }
        setLoading(false);
        return;
      }

      attempts.observe(data);
      if (data?.success || data?.code) attempts.settled();
      if (data?.error) {
        if (data.already_completed) {
          haptic.success();
          setSuccess(true);
          trackEvent("otp_success", bookingId, { already_completed: true });
          if (data?.payout) setPayout(data.payout);
        } else if (data.payment_required) {
          haptic.error();
          setError("Please collect payment before completing this job.");
          setErrorKind("payment");
        } else {
          haptic.error();
          setError(data.error);
          setErrorKind("other");
        }
        if (!data.already_completed) {
          setLoading(false);
          return;
        }
      }

      if (!data?.error) {
        haptic.success();
        setSuccess(true);
        trackEvent("otp_success", bookingId);
      }
      if (data?.payout) setPayout(data.payout);
    } catch (err: unknown) {
      haptic.error();
      setError("Network error. Please try again.");
      setErrorKind("network");
      trackEvent("otp_network_error", bookingId, { message: err instanceof Error ? err.message : "unknown" });
    } finally {
      submitLockRef.current = false;
      setLoading(false);
      stopSlowTimer();
    }
  };

  const handleBack = () => {
    if (loading) return;
    navigate(-1);
  };

  const handleDone = () => {
    // Notify other screens to refresh, then go home
    window.dispatchEvent(new CustomEvent("bookingCompleted", { detail: { bookingId } }));
    navigate("/home", { replace: true });
  };

  const handleCallCustomer = () => {
    if (!bookingMeta?.cust_phone) return;
    trackEvent("otp_call_customer", bookingId);
    window.location.href = `tel:${bookingMeta.cust_phone}`;
  };

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col">
      {guardFailed&&<div role="alert" className="p-4"><p>{displayText('Could not reach Didi Now. Please try again.')}</p><Button variant="outline" onClick={()=>setGuardAttempt(n=>n+1)}>{displayText('Try again')}</Button></div>}
      {!success ? (
        <>
          {/* Minimal header */}
          <div className="px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-2 flex items-center">
            <button
              onClick={handleBack}
              disabled={loading}
              aria-label={displayText("Back")}
              className="p-2 -ml-2 rounded-full hover:bg-muted active:scale-95 transition disabled:opacity-50"
            >
              <ArrowLeft className="w-6 h-6 text-foreground" />
            </button>
          </div>

          {/* Body — OTP is the hero */}
          <div className="flex-1 flex flex-col items-center justify-center px-6 pb-6">
            <div className="w-14 h-14 rounded-2xl bg-pink-50 flex items-center justify-center mb-5">
              <KeyRound className="w-7 h-7 text-pink-600" />
            </div>
            <h1 className="text-2xl font-semibold text-foreground tracking-tight">
              {displayText("Enter OTP")}
            </h1>
            <p className="text-sm text-muted-foreground mt-2 mb-10 text-center">
              {displayText("Ask customer for the 4-digit code")}
            </p>

            <div ref={otpContainerRef} className={cn(shake && "animate-otp-shake")}>
              <InputOTP
                maxLength={otpLength}
                value={otp}
                onChange={(v) => {
                  const cleaned = normalizeOtp(v);
                  otpRef.current = cleaned;
                  setOtp(cleaned);
                  logOtpDebug("change", { length: cleaned.length });
                  // Only clear validation error once user actually has < 4 digits
                  if (error && errorKind === "validation" && cleaned.length < otpLength) {
                    setError(null);
                    setErrorKind(null);
                  } else if (error && errorKind !== "network" && errorKind !== "timeout" && errorKind !== "validation") {
                    setError(null);
                    setErrorKind(null);
                  }
                  // Cancel any pending auto-verify if user is still typing/deleting
                  if (autoVerifyTimerRef.current) {
                    window.clearTimeout(autoVerifyTimerRef.current);
                    autoVerifyTimerRef.current = null;
                  }
                  if (cleaned.length === otpLength && !loading && !submitLockRef.current && !attempts.blocked) {
                    console.log("[OTP_AUTO_VERIFY]", { length: cleaned.length, source: "auto" });
                    // Small debounce so React state + native IME settle on low-end Android
                    autoVerifyTimerRef.current = window.setTimeout(() => {
                      autoVerifyTimerRef.current = null;
                      handleSubmit(false, cleaned);
                    }, 200);
                  }
                }}
                inputMode="numeric"
                pattern="[0-9]*"
                autoFocus
              >
                <InputOTPGroup className={otpLength > 4 ? "gap-2" : "gap-3"}>
                  {Array.from({ length: otpLength }, (_, i) => i).map((i) => (
                    <InputOTPSlot
                      key={i}
                      index={i}
                      className={cn(
                        otpLength > 4 ? "h-14 w-11 text-2xl font-semibold rounded-2xl border" : "h-16 w-16 text-3xl font-semibold rounded-2xl border",
                        "first:rounded-2xl last:rounded-2xl border-l",
                        "bg-background transition-all",
                        errorKind === "wrong_otp" || errorKind === "validation"
                          ? "border-destructive"
                          : "border-border",
                        "data-[active=true]:border-pink-500 data-[active=true]:ring-4 data-[active=true]:ring-pink-100",
                      )}
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>

            <OtpLockoutNotice state={attempts.state} seconds={attempts.seconds} unavailable={attempts.unavailable} refresh={attempts.refresh} />
            {error && !attempts.state?.locked && (
              <div className="flex items-center gap-2 text-destructive text-sm mt-6 max-w-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <p className="font-medium">{displayText(error)}</p>
                {errorKind === "network" && (
                  <button
                    onClick={() => handleSubmit(true)}
                    className="ml-1 inline-flex items-center gap-1 font-semibold underline"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> {displayText("Retry")}
                  </button>
                )}
              </div>
            )}

            {loading && showSlowWarning && (
              <p className="text-xs text-amber-600 mt-4 text-center">
                {displayText("Taking longer than usual… check your internet.")}
              </p>
            )}

            {debugMode && (
              <div className="mt-4 rounded-xl border border-border bg-muted px-3 py-2 text-xs text-muted-foreground">
                {displayText("OTP length:")} {normalizeOtp(otpRef.current).length} {displayText("· valid:")} {String(normalizeOtp(otpRef.current).length === otpLength)}
              </div>
            )}
          </div>

          {/* Sticky footer */}
          <div className="px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] bg-background">
            <Button
              onClick={() => {
                const current = normalizeOtp(otpRef.current || otp);
                console.log("[OTP_MANUAL_VERIFY]", { length: current.length, source: "manual" });
                handleSubmit(false, current);
              }}
              disabled={!guardReady || loading || attempts.blocked || normalizeOtp(otp).length !== otpLength}
              className="w-full h-14 text-base font-semibold rounded-2xl bg-pink-600 hover:bg-pink-700 text-white shadow-sm disabled:opacity-40 disabled:shadow-none"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  {displayText("Verifying…")}
                </>
              ) : (
                "Complete Job"
              )}
            </Button>
          </div>
        </>
      ) : (
        // Success — minimal auto-close screen
        <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-6 pb-[max(env(safe-area-inset-bottom),1rem)] text-center">
          {/* Success icon */}
          <div className="mb-5">
            <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mx-auto animate-in zoom-in duration-500">
              <Check className="w-10 h-10 text-green-600" strokeWidth={3} />
            </div>
            <h1 className="text-xl font-bold text-foreground mt-4">
              {displayText("Job Completed Successfully")}
            </h1>
          </div>

          {/* Amount earned */}
          <div className="mb-2">
            <p className="text-5xl font-black text-foreground">
              {payout ? `₹${payout.payout_amount}` : "—"}
            </p>
            <p className="text-sm text-muted-foreground mt-1">{displayText("earned")}</p>
          </div>

          {/* Payout status */}
          <div className="mb-8">
            <PayoutStatusBadge state={receiptPayoutState(payout)} />
          </div>

          {/* Countdown */}
          <p className="text-sm text-muted-foreground mb-6">
            {displayText("Returning to Home in")} {countdown}…
          </p>

          {/* View Earnings */}
          <Button
            onClick={() => {
              window.dispatchEvent(new CustomEvent("bookingCompleted", { detail: { bookingId } }));
              navigate("/earnings");
            }}
            variant="outline"
            className="mb-4 h-11 text-sm font-semibold rounded-xl border-pink-600 text-pink-600 hover:bg-pink-50"
          >
            {displayText("View Earnings")}
          </Button>

          {/* View Details collapsible */}
          <Collapsible className="w-full max-w-xs">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground transition mx-auto"
              >
                {displayText("View Details")} <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3 text-left bg-muted/50 rounded-2xl p-4 space-y-2 text-xs">
              {payout && (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{displayText("Booking Amount")}</span>
                    <span className="font-semibold">₹{payout.gross_amount}</span>
                  </div>
                  {payout.platform_fee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{displayText("Platform Fee ({{percent}}%)", { percent: payout.gross_amount > 0 ? Math.round((payout.platform_fee / payout.gross_amount) * 1000) / 10 : 0 })}</span>
                      <span className="font-semibold text-destructive">−₹{payout.platform_fee}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-dashed pt-2">
                    <span className="text-muted-foreground">{displayText("Your Earnings")}</span>
                    <span className="font-bold text-green-600">₹{payout.payout_amount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{displayText("Payout Method")}</span>
                    <span className="font-semibold">{resolvePayoutMethod(payout)}</span>
                  </div>
                  <p className="text-muted-foreground pt-1">
                    {displayText("Payout status updates in Earnings once Didi Now sends it.")}
                  </p>
                </>
              )}
              {completedAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{displayText("Completed At")}</span>
                  <span className="font-semibold">{formatTime(completedAt)}</span>
                </div>
              )}
              {bookingId && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{displayText("Booking ID")}</span>
                  <span className="font-mono text-[10px]">#{bookingId.slice(0, 8)}</span>
                </div>
              )}
            </CollapsibleContent>
          </Collapsible>
        </div>
      )}
    </div>
  );
}
