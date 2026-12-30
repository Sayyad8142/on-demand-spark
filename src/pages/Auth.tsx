import { duringCriticalOperation } from "@/lib/criticalOperations";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { phoneSchema, nameSchema } from '@/lib/authInput';
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronLeft, ChevronRight, FileText, Landmark, PhoneCall, ShieldCheck, Sparkles, Upload, UserRound, X, Loader2 } from "lucide-react";
import didiPartnerLogo from "@/assets/didi-partner-logo.png";
import maidServiceIcon from "@/assets/service-maid.webp";
import bathroomServiceIcon from "@/assets/service-bathroom.webp";
import { CommunityPicker } from "@/components/CommunityPicker";
import { holdSignupBank } from "@/lib/bankOnboarding";
import { AUTH_DRAFT_KEY, checkSignInEligibility, type SignInIssue } from "@/lib/loginEligibility";
import { clearSignupUpi } from '@/lib/upiOnboarding';

const SERVICES = [{
  value: "maid",
  label: "auth.services.maid",
  icon: maidServiceIcon,
  description: "Sweeping, mopping, dishes & more"
}, {
  value: "bathroom_cleaning",
  label: "auth.services.bathroom_cleaning",
  icon: bathroomServiceIcon,
  description: "Deep bathroom cleaning"
}];

const PASSBOOK_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const PASSBOOK_MAX_SIZE = 8 * 1024 * 1024;
export default function Auth() {
  useWorkerLanguage();
  const navigate = useNavigate();
  const authParams = new URLSearchParams(useLocation().search);
  const reauthenticating = authParams.get('reauthenticate') === '1';
  const registrationRequested = reauthenticating && authParams.get('registration') === '1';
  const {
    toast
  } = useToast();
  const {
    user,
    loading: authLoading
  } = useAuth();
  const {
    t,
    i18n
  } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(registrationRequested ? "signup" : "signin");
  const [communities, setCommunities] = useState<Array<{
    name: string;
    value: string;
  }>>([]);

  // Redirect if already logged in or in guest mode
  useEffect(() => {
    const isGuestMode = localStorage.getItem('guest_mode') === 'true';
    if (!reauthenticating && !authLoading && (user || isGuestMode)) {
      console.log('👤 User already logged in or in guest mode, redirecting to home');
      navigate("/home", {
        replace: true
      });
    }
  }, [user, authLoading, navigate, reauthenticating]);

  // Sign In state
  const [signInPhone, setSignInPhone] = useState("");
  const [signInStage, setSignInStage] = useState<"idle" | "checking" | "sending">("idle");
  const [signInIssue, setSignInIssue] = useState<SignInIssue | null>(null);
  const signInInFlightRef = useRef(false);
  const otpSendInFlightRef = useRef(false);
  const signInAttemptRef = useRef(0);
  const signInAbortRef = useRef<AbortController | null>(null);
  const authMountedRef = useRef(true);
  const cancelSignInAttempt = useCallback(() => {
    signInAttemptRef.current += 1;
    signInAbortRef.current?.abort();
    signInAbortRef.current = null;
    signInInFlightRef.current = false;
    setLoading(false);
    setSignInStage("idle");
  }, []);
  useEffect(() => {
    authMountedRef.current = true;
    return () => {
      authMountedRef.current = false;
      signInAttemptRef.current += 1;
      signInAbortRef.current?.abort();
    };
  }, []);

  // Sign Up state
  const [signUpFullName, setSignUpFullName] = useState("");
  const [signUpPhone, setSignUpPhone] = useState("");
  useEffect(() => { clearSignupUpi(); holdSignupBank(null); }, [user?.id, signUpPhone]);
  const [signUpCommunity, setSignUpCommunity] = useState("");
  const [signUpServices, setSignUpServices] = useState<string[]>([]);
  const [signUpStep, setSignUpStep] = useState(1);
  const [draftRestored, setDraftRestored] = useState(false);

  // Auto OTP detection moved to OtpVerify page
  // Community list is loaded and cached by <CommunityPicker/>; it reports
  // the authoritative options back so the review step can show the name.


  useEffect(() => {
    try {
      if (registrationRequested) { localStorage.removeItem(AUTH_DRAFT_KEY); return; }
      const savedDraft = localStorage.getItem(AUTH_DRAFT_KEY);
      if (!savedDraft) {
        setDraftRestored(true);
        return;
      }

      const draft = JSON.parse(savedDraft);
      if (!registrationRequested && (draft.activeTab === "signin" || draft.activeTab === "signup")) setActiveTab(draft.activeTab);
      if (typeof draft.signInPhone === "string") setSignInPhone(draft.signInPhone);
      if (["not_registered", "restricted", "recovery_required", "unavailable"].includes(draft.signInIssue)) setSignInIssue(draft.signInIssue);
      if (typeof draft.signUpFullName === "string") setSignUpFullName(draft.signUpFullName);
      if (typeof draft.signUpPhone === "string") setSignUpPhone(draft.signUpPhone);
      if (typeof draft.signUpCommunity === "string") setSignUpCommunity(draft.signUpCommunity);
      if (Array.isArray(draft.signUpServices)) setSignUpServices(draft.signUpServices.filter((service: unknown) => typeof service === "string"));
    } catch (error) {
      console.error("Could not restore auth draft:", error);
      localStorage.removeItem(AUTH_DRAFT_KEY);
    } finally {
      setDraftRestored(true);
    }
  }, [registrationRequested]);

  useEffect(() => {
    if (!draftRestored) return;

    localStorage.setItem(AUTH_DRAFT_KEY, JSON.stringify({
      activeTab,
      signInPhone,
      signInIssue,
      signUpFullName,
      signUpPhone,
      signUpCommunity,
      signUpServices,
    }));
  }, [
    activeTab,
    draftRestored,
    signInPhone,
    signInIssue,
    signUpFullName,
    signUpPhone,
    signUpCommunity,
    signUpServices,
  ]);

  const normalizePhone = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    // If it's already 12 digits starting with 91, just add the +
    if (cleaned.length === 12 && cleaned.startsWith('91')) {
      return `+${cleaned}`;
    }
    // If it's 10 digits, add +91
    if (cleaned.length === 10) {
      return `+91${cleaned}`;
    }
    // Fallback: if it starts with 91 but isn't 12 digits, or other cases
    return cleaned.startsWith('91') ? `+${cleaned}` : `+91${cleaned}`;
  };

  const canContinueSignup = nameSchema.safeParse(signUpFullName).success && phoneSchema.safeParse(signUpPhone).success && !!signUpCommunity && signUpServices.length > 0;
  const goToSignupStepTwo = async () => {
    if (loading || otpSendInFlightRef.current) return;
    if (!canContinueSignup) {
      toast({title:displayText('Please fill all required fields'),variant:'destructive'});return;
    }
    // Phone authentication is independent of provider/release availability.
    const attempt = ++signInAttemptRef.current;
    otpSendInFlightRef.current=true;setLoading(true);
    try {
      const {error}=await supabase.auth.signInWithOtp({phone:normalizePhone(signUpPhone)});
      if (!authMountedRef.current || attempt !== signInAttemptRef.current) return;
      if(error) throw error;
      navigate('/otp-verify',{state:{phone:signUpPhone,mode:'onboarding',signUpData:{fullName:signUpFullName.trim(),community:signUpCommunity,services:signUpServices,cuisineTags:[]}}});
    } catch {if (authMountedRef.current && attempt === signInAttemptRef.current) toast({title:displayText('Could not reach Didi Now. Please try again.'),variant:'destructive'});}
    finally {otpSendInFlightRef.current=false;if (authMountedRef.current && attempt === signInAttemptRef.current) setLoading(false);}
  };

  const handleSignInSendOtpInternal = async () => {
    if (signInInFlightRef.current || otpSendInFlightRef.current) return;
    if (!signInPhone) {
      toast({
        title: displayText("Please enter your phone number"),
        variant: "destructive"
      });
      return;
    }

    signInInFlightRef.current = true;
    setSignInIssue(null);

    setSignInIssue(null);
    // SECURITY: Validate phone number format before any server or OTP request.
    const validation = phoneSchema.safeParse(signInPhone);
    if (!validation.success) {
      toast({
        title: displayText("Invalid phone number"),
        description: validation.error.issues[0].message,
        variant: "destructive"
      });
      signInInFlightRef.current = false;
      return;
    }

    const attempt = ++signInAttemptRef.current;
    const controller = new AbortController();
    signInAbortRef.current = controller;
    const isCurrentAttempt = () => authMountedRef.current && attempt === signInAttemptRef.current && !controller.signal.aborted;
    let eligibilityConfirmed = false;
    try {
      setLoading(true);
      setSignInStage("checking");
      const phone = normalizePhone(signInPhone);
      const eligibility = await checkSignInEligibility(phone, controller.signal);
      if (!isCurrentAttempt()) return;
      if (eligibility !== "eligible") {
        setSignInIssue(eligibility);
        if (eligibility === "not_registered") {
          // This is a normal registration journey, not a technical failure.
          setSignUpPhone(signInPhone);
          setSignUpStep(1);
          setActiveTab("signup");
        }
        return;
      }

      if (!isCurrentAttempt()) return;
      eligibilityConfirmed = true;
      setSignInStage("sending");
      otpSendInFlightRef.current = true;
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (!isCurrentAttempt()) return;
      if (error) throw error;
      localStorage.removeItem(AUTH_DRAFT_KEY);

      navigate("/otp-verify", {
        state: {
          phone: signInPhone,
          mode: 'signin'
        }
      });
      toast({
        title: displayText("OTP sent!"),
        description: displayText("Check your phone for the verification code")
      });
    } catch (caught: unknown) {
      if (!isCurrentAttempt()) return;
      if (!eligibilityConfirmed) {
        setSignInIssue("unavailable");
      } else {
        const error = caught instanceof Error ? caught : { message: String((caught as { message?: unknown })?.message ?? caught ?? "Error") };
        toast({
          title: displayText("Error"),
          description: displayText(error.message),
          variant: "destructive"
        });
      }
    } finally {
      // Supabase OTP sending has no abort signal here; keep its separate mutex until it settles.
      otpSendInFlightRef.current = false;
      if (attempt === signInAttemptRef.current) {
        signInAbortRef.current = null;
        signInInFlightRef.current = false;
        if (authMountedRef.current) {
          setLoading(false);
          setSignInStage("idle");
        }
      }
    }
  };
  const handleSignInSendOtp = () => duringCriticalOperation(handleSignInSendOtpInternal);
  // Each step starts at its heading instead of retaining the previous step's scroll position.
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [signUpStep]);

  // OTP verification is now handled in OtpVerify page
  return <div className={activeTab === "signup" && signUpStep === 2 ? "safe-area-pt safe-area-pb min-h-screen bg-background px-5 py-3 sm:px-6" : "safe-area-pt safe-area-pb min-h-screen flex items-start justify-center bg-gradient-to-br from-primary/5 to-primary/10 p-2 sm:items-center sm:p-4"}>
      <div className="mx-auto w-full min-w-0 max-w-md space-y-3">
        {/* Guest Button - Top Right */}
        <div className={activeTab === "signup" && signUpStep === 2 ? "hidden" : "flex justify-end"}>
          <Button variant="ghost" size="icon" onClick={() => {
          cancelSignInAttempt();
          localStorage.setItem('guest_mode', 'true');
          toast({
            title: displayText("Guest Mode"),
            description: displayText("Exploring as guest with demo data")
          });
          navigate("/home");
        }} className="h-8 w-8 rounded-full bg-background/80 backdrop-blur-sm shadow-sm" title={t('auth.continueAsGuest', 'Continue as Guest')}>
            <UserRound className="h-4 w-4" />
          </Button>
        </div>

        <Card className={activeTab === "signup" && signUpStep === 2 ? "w-full min-w-0 border-0 bg-background shadow-none" : "w-full min-w-0"}>
        <CardHeader className={activeTab === "signup" && signUpStep === 2 ? "hidden" : "space-y-1"}>
          <div className={`flex justify-center ${activeTab === "signup" && signUpStep === 2 ? "mb-1" : "mb-4"}`}>
            <img src={didiPartnerLogo} alt="Didi Now Partner" className={activeTab === "signup" && signUpStep === 2 ? "h-14 w-14" : "h-24 w-24"} />
          </div>
          
          
        </CardHeader>
        <CardContent className={activeTab === "signup" && signUpStep === 2 ? "p-0" : undefined}>
            <Tabs value={activeTab} onValueChange={(value) => { setSignInIssue(null); if (value !== "signin") cancelSignInAttempt(); setActiveTab(value); }} className="w-full">
            <TabsList className={activeTab === "signup" && signUpStep === 2 ? "hidden" : "grid w-full grid-cols-2"}>
              <TabsTrigger value="signin">{t('auth.signIn')}</TabsTrigger>
              <TabsTrigger value="signup">{t('auth.signUp')}</TabsTrigger>
            </TabsList>

            {/* Sign In Tab */}
            <TabsContent value="signin" className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="signin-phone">{t('auth.phoneLabel')}</Label>
                <Input id="signin-phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={signInPhone} onChange={e => { setSignInPhone(e.target.value); setSignInIssue(null); }} maxLength={10} disabled={loading} />
              </div>

              {signInIssue === "unavailable" && <div role="alert" className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
                <p className="text-sm text-foreground">{t("auth.accountVerificationFailed")}</p>
                <Button type="button" variant="outline" size="sm" onClick={handleSignInSendOtp} disabled={loading}>{t("retry", "Retry")}</Button>
              </div>}
              {(signInIssue === "restricted" || signInIssue === "recovery_required") && <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
                <div className="space-y-1">
                  <p className="font-semibold text-destructive">{t("auth.accountRestricted")}</p>
                  <p className="text-sm text-muted-foreground">{t(signInIssue === "recovery_required" ? "auth.accountRecoveryRequired" : "auth.accountRestrictedDescription")}</p>
                </div>
                <Button asChild type="button" variant="outline" className="w-full"><a href="tel:8008180018">{t("auth.contactSupport")}</a></Button>
              </div>}

              <Button onClick={handleSignInSendOtp} disabled={loading || !signInPhone} className="w-full">
                {signInStage === "checking" ? t("auth.checkingAccount") : signInStage === "sending" ? t("auth.sendingOtp") : loading ? t("auth.sending") : t("auth.sendOtp")}
              </Button>
            </TabsContent>

            {/* Sign Up Tab */}
            <TabsContent value="signup" className={signUpStep === 2 ? "space-y-3" : "space-y-5"}>
              <div className={signUpStep === 2 ? "hidden" : "rounded-2xl bg-primary/10 p-1"}>
                <div className={`grid grid-cols-3 gap-1 text-center font-semibold ${signUpStep === 2 ? "text-[10px]" : "text-[11px]"}`}>
                  {[displayText("Basic"), displayText("Payout"), displayText("Confirm")].map((label, index) => {
                    const stepNumber = index + 1;
                    const active = signUpStep === stepNumber;
                    const complete = signUpStep > stepNumber;
                    return (
                      <button
                        key={label}
                        type="button"
                        disabled={stepNumber !== 1}
                        className={`rounded-lg px-1.5 ${signUpStep === 2 ? "py-1" : "py-2"} transition-all ${
                          active || complete ? "bg-background text-primary shadow-sm" : "text-muted-foreground"
                        }`}
                      >
                        <span className={`mx-auto flex items-center justify-center rounded-full bg-primary/15 text-xs ${signUpStep === 2 ? "mb-0.5 h-5 w-5" : "mb-1 h-6 w-6"}`}>
                          {complete ? <Check className="h-3.5 w-3.5" /> : stepNumber}
                        </span>
                        {displayText(label)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {signUpStep === 1 && (
                <div className="space-y-5 rounded-3xl border bg-card p-4 shadow-sm">
                  <div>
                    <p className="text-lg font-bold">{displayText("Step 1: Verify your phone")}</p>
                    <p className="text-sm text-muted-foreground">{displayText("Tell us where you work and what service you provide.")}</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="signup-name" className="text-base">{t('auth.fullNameLabel')}</Label>
                    <Input id="signup-name" type="text" placeholder={t('auth.namePlaceholder')} value={signUpFullName} onChange={e => setSignUpFullName(e.target.value)} disabled={loading} className="h-12 rounded-2xl text-base" />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="signup-phone" className="text-base">{t('auth.phoneLabel')} *</Label>
                    <Input id="signup-phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={signUpPhone} onChange={e => { setSignUpPhone(e.target.value); setSignInIssue(null); }} maxLength={10} disabled={loading} className="h-12 rounded-2xl text-base" />
                    {signInIssue === "not_registered" && <div role="status" className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                      <p className="text-sm font-semibold text-primary">{t("auth.accountNotRegistered")}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{t("auth.signUpFirst")}</p>
                    </div>}
                  </div>

                  <div className="space-y-3">
                    <Label className="text-base">{t('auth.communityLabel')}</Label>
                    <CommunityPicker
                      value={signUpCommunity}
                      onChange={setSignUpCommunity}
                      disabled={loading}
                      onOptionsLoaded={setCommunities}
                    />

                  </div>

                  <div className="space-y-3">
                    <Label className="text-base">{displayText("Service Type")}</Label>
                    <div className="grid grid-cols-2 gap-3">
                      {SERVICES.map(service => {
                        const isSelected = signUpServices.includes(service.value);
                        const isMaid = service.value === "maid";
                        const serviceTitle = serviceLabel(service.value);
                        const serviceImg = isMaid ? maidServiceIcon : bathroomServiceIcon;
                        const serviceDesc = isMaid
                          ? displayText("Sweeping, mopping, dishwashing & more")
                          : displayText("Deep bathroom & tile cleaning");
                        return (
                          <button
                            key={service.value}
                            type="button"
                            onClick={() => {
                              if (isSelected) {
                                setSignUpServices(prev => prev.filter(s => s !== service.value));
                              } else {
                                setSignUpServices(prev => [...prev, service.value]);
                              }
                            }}
                            disabled={loading}
                            className={`group relative flex flex-col overflow-hidden rounded-[20px] border-2 text-left transition-all duration-200 ${
                              isSelected
                                ? 'border-[#ff007a] bg-[#ff007a]/[0.06] shadow-[0_8px_24px_-6px_rgba(255,0,122,0.25)]'
                                : 'border-transparent bg-white shadow-[0_2px_12px_-4px_rgba(0,0,0,0.08)] hover:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.12)]'
                            }`}
                          >
                            {/* Image */}
                            <div className="relative h-32 w-full overflow-hidden">
                              <img
                                src={serviceImg}
                                alt={serviceTitle}
                                loading="lazy"
                                width={512}
                                height={512}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              {/* Checkmark overlay */}
                              <span className={`absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all ${isSelected ? 'border-[#ff007a] bg-[#ff007a] text-white shadow-md scale-110' : 'border-white/80 bg-white/80 text-transparent'}`}>
                                <Check className="h-3.5 w-3.5" strokeWidth={3} />
                              </span>
                            </div>

                            {/* Text content */}
                            <div className="flex flex-1 flex-col justify-between p-3">
                              <div>
                                <span className={`block text-sm font-bold leading-tight ${isSelected ? 'text-[#ff007a]' : 'text-gray-900'}`}>
                                  {serviceTitle}
                                </span>
                                <span className="mt-1 block text-[11px] leading-snug text-gray-500">
                                  {serviceDesc}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Button onClick={() => void duringCriticalOperation(goToSignupStepTwo)} disabled={loading || !canContinueSignup} className="h-12 w-full rounded-2xl text-base font-semibold">
                    {displayText(loading ? "Checking..." : "Verify phone & continue")}
                  </Button>
                </div>
              )}

            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Language Selector - Below Card */}
      <div className="flex items-center justify-center gap-1 rounded-full bg-background/80 p-1.5 shadow-sm backdrop-blur-sm">
        <Button variant={i18n.language === 'en' ? 'default' : 'ghost'} size="sm" onClick={() => {
          i18n.changeLanguage('en');
          localStorage.setItem('language', 'en');
          toast({
            title: displayText("Language changed to English")
          });
        }} className="h-8 rounded-full px-3 text-xs">
          English
        </Button>
        <Button variant={i18n.language === 'hi' ? 'default' : 'ghost'} size="sm" onClick={() => {
          i18n.changeLanguage('hi');
          localStorage.setItem('language', 'hi');
          toast({
            title: "भाषा हिंदी में बदल गई"
          });
        }} className="h-8 rounded-full px-3 text-xs">
          हिंदी
        </Button>
        <Button variant={i18n.language === 'te' ? 'default' : 'ghost'} size="sm" onClick={() => {
          i18n.changeLanguage('te');
          localStorage.setItem('language', 'te');
          toast({
            title: "భాష తెలుగులోకి మార్చబడింది"
          });
        }} className="h-8 rounded-full px-3 text-xs">
          తెలుగు
        </Button>
      </div>

      {/* Call Support Button */}
      <div className="!mt-6 px-[25px] text-center">
        <Button asChild className="h-12 w-full rounded-[14px] bg-[#16A34A] text-base font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#15803D] active:scale-[0.98] active:bg-[#166534] motion-reduce:transform-none motion-reduce:transition-none">
          <a href="tel:8008180018" aria-describedby="call-manager-help">
            <PhoneCall aria-hidden="true" className="h-5 w-5" />
            {t('auth.callManager')}
          </a>
        </Button>
        <p id="call-manager-help" className="mt-2 text-xs leading-relaxed text-gray-500">
          {t('auth.callManagerHelp')}
        </p>
      </div>


      </div>
    </div>;
}
