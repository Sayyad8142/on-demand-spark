import { displayText } from "@/i18n/display";
import { useQueryClient } from '@tanstack/react-query';
import { readWorkerOperationalState } from '@/lib/workerOperationalState';
import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Capacitor } from '@capacitor/core';
import { useTranslation } from "react-i18next";
import { ArrowLeft, Phone, Shield, CheckCircle2 } from "lucide-react";
import didiPartnerLogo from "@/assets/didi-partner-logo.png";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { REGISTRATION_ERROR_TEXT, takeSignupBank } from "@/lib/bankOnboarding";
import { clearAccountBrowserData } from "@/lib/accountDataCleanup";
import { errorMessage } from "@/lib/errorMessage";
import type { PluginListenerHandle } from "@capacitor/core";
import { checkSignInEligibility, revalidateSignInEligibility, saveSignInIssue, type SignInIssue } from "@/lib/loginEligibility";
import { useAuth } from "@/hooks/useAuth";
import { clearSignupUpi, readRegistrationBankPolicy, samePayoutSession } from '@/lib/upiOnboarding';
import {saveApplicant,ONBOARDING_UNAVAILABLE} from '@/lib/workerBankOnboarding';
import { captureStartupScope } from '@/lib/startupSession';

const AuthBridge = window.Capacitor?.Plugins?.AuthBridge;
interface SmsReceived { otp?: string; message?: string }
interface SmsRetriever {
  startWatching: () => Promise<unknown>;
  addListener: (event: "smsReceived" | "smsError", callback: (data: SmsReceived) => void) => Promise<PluginListenerHandle>;
  removeAllListeners?: () => void;
  stopWatching?: () => Promise<void>;
}
// @ts-expect-error -- native-only bridge is absent from Capacitor's web type registry
const SmsRetrieverPlugin = window.Capacitor?.Plugins?.SmsRetrieverPlugin as SmsRetriever | undefined;

interface OtpVerifyState {
  phone: string;
  mode: 'signin' | 'signup' | 'onboarding';
  signUpData?: {
    fullName: string;
    community: string;
    services: string[];
    cuisineTags: string[];
    upiRequested?: boolean;
    bankRequested?: boolean;
    bankDetails?: {
      account_holder_name: string;
      bank_account_number: string;
      ifsc_code: string;
      bank_name: string | null;
    } | null;
    payoutReady?: boolean;
    passbookFile?: File | null;
  };
}

export default function OtpVerify() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const location = useLocation();
  const { toast } = useToast();
  const { clearRejectedLoginSession, loading: authLoading } = useAuth();
  const { t } = useTranslation();
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);
  const [resendTimer, setResendTimer] = useState(30);
  const [canResend, setCanResend] = useState(false);
  const resendInFlightRef = useRef(false);
  const resendAttemptRef = useRef(0);
  const resendAbortRef = useRef<AbortController | null>(null);
  const otpMountedRef = useRef(true);
  const verifyInFlightRef = useRef(false);
  const signupConsumedRef = useRef(false);
  const verifiedOnboardingUser = useRef<string|null>(null);
  const [hasVerifiedSession,setHasVerifiedSession]=useState(false);
  const verifiedOnboardingSession = useRef<{token:string;current:()=>boolean}|null>(null);
  const cancelPendingResend = useCallback(() => {
    resendAttemptRef.current += 1;
    resendAbortRef.current?.abort();
    resendAbortRef.current = null;
    resendInFlightRef.current = false;
    if (otpMountedRef.current) setLoading(false);
  }, []);
  useEffect(() => {
    otpMountedRef.current = true;
    return () => {
      otpMountedRef.current = false;
      resendAttemptRef.current += 1;
      resendAbortRef.current?.abort();
      clearSignupUpi(); takeSignupBank();
    };
  }, []);

  // Get state from navigation, falling back to sessionStorage so a
  // page reload / live-update / app resume keeps the user on this page
  // instead of bouncing back to /auth.
  const OTP_STATE_KEY = 'didi_otp_verify_state';
  const navState = location.state as OtpVerifyState | null;
  const [state, setState] = useState<OtpVerifyState | null>(() => {
    if (navState?.phone) return navState;
    try {
      const raw = sessionStorage.getItem(OTP_STATE_KEY);
      if (raw) return JSON.parse(raw) as OtpVerifyState;
    } catch { /* storage unavailable */ }
    return null;
  });

  // Persist nav state into sessionStorage on first mount; clear on redirect.
  useEffect(() => {
    if (navState?.phone) {
      try {
        // Files and raw bank values cannot be serialized into resume state.
        const safe: OtpVerifyState = {
          phone: navState.phone,
          mode: navState.mode,
          signUpData: navState.signUpData
            ? { ...navState.signUpData, passbookFile: null, bankDetails: null }
            : undefined,
        };
        sessionStorage.setItem(OTP_STATE_KEY, JSON.stringify(safe));
      } catch { /* storage unavailable */ }
      setState(navState);
    }
  }, [navState]);

  // Redirect only when truly nothing to resume from.
  useEffect(() => {
    if (!state?.phone) {
      try { sessionStorage.removeItem(OTP_STATE_KEY); } catch { /* storage unavailable */ }
      navigate("/auth", { replace: true });
    }
  }, [state, navigate]);

  // Resume the existing Auth session, never replay the consumed SMS code. This
  // only enables the eligibility check; the server still proves fresh OTP.
  useEffect(()=>{
    if(authLoading || !state?.phone || state.mode==='signin')return;
    let disposed=false;
    void supabase.auth.getSession().then(({data,error})=>{
      const session=data.session;
      if(disposed || error || !session?.access_token || session.user.phone?.replace(/\D/g,'').slice(-10)!==state.phone.replace(/\D/g,'').slice(-10))return;
      const scope=captureStartupScope(session.user.id);
      if(!scope.current())return;
      verifiedOnboardingUser.current=session.user.id;
      verifiedOnboardingSession.current={token:session.access_token,current:scope.current};
      setHasVerifiedSession(true);
    }).catch(()=>{});
    return ()=>{disposed=true;};
  },[state,authLoading]);

  // Resend timer
  useEffect(() => {
    if (resendTimer > 0) {
      const timer = setTimeout(() => setResendTimer(prev => prev - 1), 1000);
      return () => clearTimeout(timer);
    } else {
      setCanResend(true);
    }
  }, [resendTimer]);

  // Auto OTP detection for Android
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !SmsRetrieverPlugin) {
      console.log('📱 SMS Retriever not available (not native or plugin missing)');
      return;
    }

    let disposed = false;
    const handles: PluginListenerHandle[] = [];
    const keep = async (pending: Promise<PluginListenerHandle>) => {
      const handle = await pending;
      if (disposed) void handle.remove(); else handles.push(handle);
    };

    const startSmsRetriever = async () => {
      try {
        // Start watching for SMS
        const result = await SmsRetrieverPlugin.startWatching();
        if (disposed) return;
        console.log('📱 SMS Retriever started:', result);

        // Listen for SMS events
        await keep(SmsRetrieverPlugin.addListener('smsReceived', (data: SmsReceived) => {
          if (disposed) return;
          console.log('📱 SMS received event');

          // Get OTP directly from native layer if available, or extract from message
          let detectedOtp = data.otp;
          if (!detectedOtp) {
            const message = data.message || '';
            const otpMatch = message.match(/\b(\d{6})\b/);
            if (otpMatch) {
              detectedOtp = otpMatch[1];
            }
          }

          if (detectedOtp) {
            console.log('📱 Auto-filling OTP');
            setOtp(detectedOtp);
            setAutoDetected(true);
            toast({
              title: t('auth.otpAutoDetected', 'OTP Auto-detected'),
              description: t('auth.otpAutoFilled', 'Code filled automatically')
            });
          }
        }));

        // Also listen for errors
        await keep(SmsRetrieverPlugin.addListener('smsError', (error: SmsReceived) => {
          if (disposed) return;
          console.log('📱 SMS Retriever error/timeout:', error);
        }));
      } catch (error) {
        console.error('❌ SMS Retriever error:', error);
      }
    };

    console.log('📱 Starting SMS Retriever for OTP page...');
    startSmsRetriever();

    return () => {
      disposed = true;
      if (SmsRetrieverPlugin) {
        console.log('📱 Cleaning up SMS Retriever...');
        handles.forEach(handle => { void handle.remove(); });
        SmsRetrieverPlugin.stopWatching?.().catch(() => {});
      }
    };
  }, [toast, t]);

  function normalizePhone(phone: string) {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 12 && cleaned.startsWith('91')) {
      return `+${cleaned}`;
    }
    if (cleaned.length === 10) {
      return `+91${cleaned}`;
    }
    return cleaned.startsWith('91') ? `+${cleaned}` : `+91${cleaned}`;
  }

  const rejectSignIn = useCallback(async (issue: SignInIssue, phone: string) => {
    signupConsumedRef.current = true;
    await clearRejectedLoginSession();
    try { sessionStorage.removeItem(OTP_STATE_KEY); } catch { /* storage unavailable */ }
    clearAccountBrowserData();
    saveSignInIssue(issue, phone);
    navigate("/auth", { replace: true });
  }, [navigate, clearRejectedLoginSession]);

  const handleVerifyOtp = useCallback(async () => {
    if (!state?.phone || (otp.length !== 6 && !(state.mode !== 'signin' && verifiedOnboardingUser.current)) || verifyInFlightRef.current || signupConsumedRef.current) return;
    verifyInFlightRef.current = true;

    try {
      setLoading(true);
      const phone = normalizePhone(state.phone);

      // A failed draft prepare can be retried without reusing an already-consumed SMS code.
      const existing = state.mode !== 'signin' && verifiedOnboardingUser.current
        ? await supabase.auth.getSession() : null;
      if (existing && (existing.error || existing.data.session?.user.id !== verifiedOnboardingUser.current || !verifiedOnboardingSession.current?.current() || !existing.data.session?.access_token)) throw new Error(REGISTRATION_ERROR_TEXT.not_signed_in);
      const { data, error } = existing
        ? {data:{user:existing.data.session?.user,session:existing.data.session},error:existing.error}
        : await supabase.auth.verifyOtp({phone,token:otp,type:'sms'});

      if (error) throw error;
      if (!data.user) throw new Error("No user returned");
      const scope = captureStartupScope(data.user.id);
      if (!otpMountedRef.current || !scope.current()) return;
      if (state.mode === 'onboarding' || state.mode === 'signup') {
        if (!state.signUpData || !await samePayoutSession(data.user.id)) throw new Error(ONBOARDING_UNAVAILABLE);
        verifiedOnboardingUser.current=data.user.id;
        setHasVerifiedSession(true);
        if (!data.session?.access_token) throw new Error(ONBOARDING_UNAVAILABLE);
        verifiedOnboardingSession.current={token:data.session.access_token,current:scope.current};
        const applicant={fullName:state.signUpData.fullName,services:state.signUpData.services,community:state.signUpData.community};
        saveApplicant(data.user.id,applicant);
        const operational = await readWorkerOperationalState(data.user.id);
        if (!otpMountedRef.current || !scope.current()) return;
        if (operational.kind !== 'confirmed' || operational.state.status === 'unavailable') throw new Error('Could not check registration eligibility. Please try again.');
        queryClient.setQueryData(['worker-operational-state', data.user.id], operational.state);
        if (operational.state.status === 'reauthentication_required') {
          if(!operational.state.registration_restricted){verifiedOnboardingUser.current=null;verifiedOnboardingSession.current=null;setHasVerifiedSession(false);}
          throw new Error(operational.state.registration_restricted ? REGISTRATION_ERROR_TEXT.worker_reregistration_restricted : REGISTRATION_ERROR_TEXT.reauthentication_required);
        }
        // Fresh applicants use the installed register_worker_v2 contract. The
        // absent draft endpoint fails browser preflight before exposing its 404.
        // Only an existing operational worker may need the older draft reader.
        if (operational.state.status === 'current') {
          signupConsumedRef.current=true;
          try {sessionStorage.removeItem(OTP_STATE_KEY);} catch { /* unavailable */ }
          navigate('/home',{replace:true});
          return;
        }
        if (Capacitor.isNativePlatform() && AuthBridge && data.session?.access_token) await AuthBridge.saveToken({token:data.session.access_token});
        if (!otpMountedRef.current || !scope.current()) return;
        signupConsumedRef.current=true;
        try {sessionStorage.removeItem(OTP_STATE_KEY);} catch { /* unavailable */ }
        navigate('/bank-onboarding',{replace:true});
        return;
      }
      if (state.mode === 'signin') {
        // Revalidate after verification. The server derives both login and worker
        // identity from this verified session; no client-supplied worker id is used.
        let eligibility;
        try {
          eligibility = await revalidateSignInEligibility();
        } catch {
          if (!otpMountedRef.current || !scope.current()) return;
          await rejectSignIn("unavailable", state.phone);
          return;
        }
        if (!otpMountedRef.current || !scope.current()) return;
        if (eligibility !== "eligible") {
          await rejectSignIn(eligibility, state.phone);
          return;
        }
      }
      queryClient.removeQueries({queryKey:['worker-operational-state',data.user.id]});
      // React Router may schedule the navigation; loading=false must not consume this code twice.
      signupConsumedRef.current = true;

      // Save JWT to native storage
      if (Capacitor.isNativePlatform() && AuthBridge && data.session?.access_token) {
        console.log('🔐 [OTP Page] Saving JWT...');
        try {
          await AuthBridge.saveToken({ token: data.session.access_token });
          if (!otpMountedRef.current || !scope.current()) return;
          console.log('✅ [OTP Page] JWT saved successfully');
        } catch (err) {
          console.error('❌ [OTP Page] Failed to save JWT:', err);
        }
      }

      toast({
        title: t('auth.success', 'Success!'),
        description: state.mode === 'signin' 
          ? t('auth.signedIn', 'Signed in successfully') 
          : t('auth.accountCreated', 'Account created successfully')
      });

      // Clear resume state once OTP is verified
      try { sessionStorage.removeItem(OTP_STATE_KEY); } catch { /* storage unavailable */ }

      // Navigate based on mode. Fallback with window.location because the
      // react-router navigate is occasionally swallowed by the auth-state
      // change re-render on native webview (toast shows "Signed in" but
      // the page stays on /otp-verify until the app is reopened).
      const target = '/home';
      navigate(target, { replace: true });
      setTimeout(() => {
        if (window.location.pathname.startsWith('/otp')) {
          console.warn('[OtpVerify] navigate() did not change route, forcing hard redirect to', target);
          window.location.replace(target);
        }
      }, 400);
    } catch (error: unknown) {
      toast({
        title: t('auth.error', 'Error'),
        description: displayText(errorMessage(error, t('auth.error', 'Error'))),
        variant: "destructive"
      });
      setOtp("");
    } finally {
      verifyInFlightRef.current = false;
      setLoading(false);
    }
  }, [state, otp, toast, t, navigate, rejectSignIn, queryClient]);

  // Auto-verify only after the current callback and loading state are known.
  useEffect(() => {
    if (otp.length === 6 && !loading) void handleVerifyOtp();
  }, [otp, loading, handleVerifyOtp]);

  const handleResendOtp = async () => {
    if (!state?.phone || !canResend || resendInFlightRef.current) return;

    resendInFlightRef.current = true;
    const attempt = ++resendAttemptRef.current;
    const controller = new AbortController();
    resendAbortRef.current = controller;
    const isCurrentAttempt = () => otpMountedRef.current && attempt === resendAttemptRef.current && !controller.signal.aborted;
    let checkingAccount = state.mode === "signin";
    try {
      setLoading(true);
      const phone = normalizePhone(state.phone);

      if (state.mode === "signin") {
        const eligibility = await checkSignInEligibility(phone, controller.signal);
        if (!isCurrentAttempt()) return;
        if (eligibility !== "eligible") {
          await rejectSignIn(eligibility, state.phone);
          return;
        }
      }
      if (!isCurrentAttempt()) return;
      checkingAccount = false;
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw error;

      setResendTimer(30);
      setCanResend(false);
      toast({
        title: t('auth.otpResent', 'OTP Resent'),
        description: t('auth.checkPhone', 'Check your phone for the verification code')
      });
    } catch (error: unknown) {
      if (!isCurrentAttempt()) return;
      toast({
        title: t('auth.error', 'Error'),
        description: checkingAccount ? t("auth.accountVerificationFailed") : errorMessage(error, t('auth.error', 'Error')),
        variant: "destructive"
      });
    } finally {
      if (attempt === resendAttemptRef.current) {
        resendAbortRef.current = null;
        resendInFlightRef.current = false;
        if (otpMountedRef.current) setLoading(false);
      }
    }
  };

  const maskedPhone = state?.phone ? 
    `${state.phone.slice(0, 2)}****${state.phone.slice(-4)}` : '';

  if (!state?.phone) {
    return null;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/5 to-primary/10 p-4">
      <div className="w-full max-w-md space-y-4">
        {/* Back Button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => { cancelPendingResend(); try { sessionStorage.removeItem(OTP_STATE_KEY); } catch { /* storage unavailable */ } navigate("/auth"); }}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('common.back', 'Back')}
        </Button>

        <Card className="w-full">
          <CardHeader className="space-y-4 text-center">
            <div className="flex justify-center">
              <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                <Shield className="w-10 h-10 text-primary" />
              </div>
            </div>
            <CardTitle className="text-2xl">
              {t('auth.verifyOtp', 'Verify OTP')}
            </CardTitle>
            <CardDescription className="text-base">
              {t('auth.otpSentTo', 'We have sent a 6-digit OTP to')}
              <br />
              <span className="font-semibold text-foreground flex items-center justify-center gap-2 mt-1">
                <Phone className="h-4 w-4" />
                +91 {maskedPhone}
              </span>
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* OTP Input */}
            <div className="flex flex-col items-center gap-4">
              <InputOTP
                maxLength={6}
                value={otp}
                onChange={setOtp}
                disabled={loading}
                autoFocus
                inputMode="numeric"
                pattern="[0-9]*"
                containerClassName="gap-2"
              >
                <InputOTPGroup className="gap-1 sm:gap-2">
                  <InputOTPSlot index={0} className="w-9 sm:w-12 h-14 text-xl font-bold border-2 rounded-lg" />
                  <InputOTPSlot index={1} className="w-9 sm:w-12 h-14 text-xl font-bold border-2 rounded-lg" />
                  <InputOTPSlot index={2} className="w-9 sm:w-12 h-14 text-xl font-bold border-2 rounded-lg" />
                  <InputOTPSlot index={3} className="w-9 sm:w-12 h-14 text-xl font-bold border-2 rounded-lg" />
                  <InputOTPSlot index={4} className="w-9 sm:w-12 h-14 text-xl font-bold border-2 rounded-lg" />
                  <InputOTPSlot index={5} className="w-9 sm:w-12 h-14 text-xl font-bold border-2 rounded-lg" />
                </InputOTPGroup>
              </InputOTP>

              {autoDetected && (
                <div className="flex items-center gap-2 text-green-600 text-sm">
                  <CheckCircle2 className="h-4 w-4" />
                  {t('auth.otpAutoDetected', 'OTP Auto-detected')}
                </div>
              )}
            </div>

            {/* Verify Button */}
            <Button
              onClick={handleVerifyOtp}
              disabled={loading || (otp.length !== 6 && !(state?.mode !== 'signin' && verifiedOnboardingUser.current))}
              className="w-full h-12 text-base font-semibold"
            >
              {loading ? t('auth.verifying', 'Verifying...') : state?.mode !== 'signin' && verifiedOnboardingUser.current ? displayText('Retry secure setup') : t('auth.verifyOtp', 'Verify OTP')}
            </Button>

            {/* Resend OTP */}
            {!hasVerifiedSession && <div className="text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                {t('auth.didntReceive', "Didn't receive the OTP?")}
              </p>
              {canResend ? (
                <Button
                  variant="link"
                  onClick={handleResendOtp}
                  disabled={loading}
                  className="text-primary font-semibold"
                >
                  {t('auth.resendOtp', 'Resend OTP')}
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t('auth.resendIn', 'Resend in')} <span className="font-semibold text-primary">{resendTimer}s</span>
                </p>
              )}
            </div>}

            {/* Change Number */}
            <Button
              variant="outline"
              onClick={() => { cancelPendingResend(); try { sessionStorage.removeItem(OTP_STATE_KEY); } catch { /* storage unavailable */ } navigate("/auth"); }}
              disabled={loading}
              className="w-full"
            >
              {t('auth.changePhone', 'Change Phone Number')}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
