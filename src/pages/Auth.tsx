import { duringCriticalOperation } from "@/lib/criticalOperations";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { z } from "zod";
import { Capacitor } from '@capacitor/core';
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronLeft, ChevronRight, FileText, Landmark, Phone, ShieldCheck, Sparkles, Upload, UserRound, X, Loader2 } from "lucide-react";
import didiPartnerLogo from "@/assets/didi-partner-logo.png";
import maidServiceIcon from "@/assets/service-maid.webp";
import bathroomServiceIcon from "@/assets/service-bathroom.webp";
import { CommunityPicker } from "@/components/CommunityPicker";
import { SECURE_BANK_ONBOARDING_ENABLED, bankErrorField, holdSignupBank, isBankInputEmpty, validateOptionalSignupBank, type BankField } from "@/lib/bankOnboarding";
import { BankSetupOptions } from "@/components/bank/BankSetupOptions";
import { PassbookScanCard } from "@/components/bank/PassbookScanCard";
import { type PassbookFields } from "@/lib/passbookText";
import { BankFields, BankSecurityNote, focusBankError } from "@/components/bank/BankFields";
import { mergeBankScan, type BankFormKey, type BankManualEdits } from "@/lib/bankFormScan";
import type { PassbookKey } from "@/lib/passbookConfidence";
import type { IfscEntry } from "@/lib/passbookDirectory";
import { AUTH_DRAFT_KEY, checkSignInEligibility, type SignInIssue } from "@/lib/loginEligibility";
import { usePayoutOnboardingConfig } from '@/hooks/usePayoutOnboardingConfig';
import { UpiRegistrationFields } from '@/components/payouts/UpiRegistrationFields';
import { holdSignupUpi, clearSignupUpi, validOptionalUpi, readPayoutOnboardingConfig, UPI_INVALID, UPI_COLLECTION_UNAVAILABLE } from '@/lib/upiOnboarding';

// @ts-ignore - Capacitor bridge
const AuthBridge = window.Capacitor?.Plugins?.AuthBridge;
// @ts-ignore - SMS Retriever bridge
const SmsRetrieverPlugin = window.Capacitor?.Plugins?.SmsRetrieverPlugin;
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

// SECURITY: Input validation schemas
const phoneSchema = z.string().regex(/^[6-9]\d{9}$/, 'Invalid phone number. Must be 10 digits starting with 6-9').length(10, 'Phone number must be exactly 10 digits');
const nameSchema = z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name must not exceed 100 characters').regex(/^[a-zA-Z\s]+$/, 'Name can only contain letters and spaces');
const otpSchema = z.string().regex(/^\d{6}$/, 'OTP must be exactly 6 digits').length(6);
const ifscSchema = z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code (e.g., HDFC0001234)');
const accountNumberSchema = z.string().regex(/^\d{9,18}$/, 'Account number must be 9–18 digits');
const PASSBOOK_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const PASSBOOK_MAX_SIZE = 8 * 1024 * 1024;
export default function Auth() {
  useWorkerLanguage();
  const navigate = useNavigate();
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
  const [activeTab, setActiveTab] = useState("signin");
  const [communities, setCommunities] = useState<Array<{
    name: string;
    value: string;
  }>>([]);

  // Redirect if already logged in or in guest mode
  useEffect(() => {
    const isGuestMode = localStorage.getItem('guest_mode') === 'true';
    if (!authLoading && (user || isGuestMode)) {
      console.log('👤 User already logged in or in guest mode, redirecting to home');
      navigate("/home", {
        replace: true
      });
    }
  }, [user, authLoading, navigate]);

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
  const [signUpUpi, setSignUpUpi] = useState('');
  const payoutOnboarding = usePayoutOnboardingConfig(user?.id);
  useEffect(() => { setSignUpUpi(''); clearSignupUpi(); holdSignupBank(null); }, [user?.id, signUpPhone]);
  const [signUpCommunity, setSignUpCommunity] = useState("");
  const [signUpServices, setSignUpServices] = useState<string[]>([]);
  // Bank account details (optional during signup)
  const [signUpAccountHolderName, setSignUpAccountHolderName] = useState("");
  const [signUpBankAccountNumber, setSignUpBankAccountNumber] = useState("");
  const [signUpConfirmAccountNumber, setSignUpConfirmAccountNumber] = useState("");
  const [signUpIfscCode, setSignUpIfscCode] = useState("");
  const [signUpBankName, setSignUpBankName] = useState("");
  const [signUpBranch, setSignUpBranch] = useState("");
  const [showSignupBankErrors, setShowSignupBankErrors] = useState(false);
  const [signUpPassbookFile, setSignUpPassbookFile] = useState<File | null>(null);
  const [extractingPassbook, setExtractingPassbook] = useState(false);
  const [signUpStep, setSignUpStep] = useState(1);
  const [showBankDetails, setShowBankDetails] = useState(true);
  const [draftRestored, setDraftRestored] = useState(false);
  const passbookInputRef = useRef<HTMLInputElement>(null);

  // Auto OTP detection moved to OtpVerify page
  // Community list is loaded and cached by <CommunityPicker/>; it reports
  // the authoritative options back so the review step can show the name.


  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem(AUTH_DRAFT_KEY);
      if (!savedDraft) {
        setDraftRestored(true);
        return;
      }

      const draft = JSON.parse(savedDraft);
      if (draft.activeTab === "signin" || draft.activeTab === "signup") setActiveTab(draft.activeTab);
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
  }, []);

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

  const selectedCommunityName = communities.find(community => community.value === signUpCommunity)?.name || "Not selected";
  const selectedServiceLabels = signUpServices.map(serviceValue => {
    const service = SERVICES.find(item => item.value === serviceValue);
    return service ? t(service.label) : serviceValue;
  });
  const canContinueSignup = !!signUpFullName && !!signUpPhone && !!signUpCommunity && signUpServices.length > 0;

  const signupBankInput = () => ({ holder: signUpAccountHolderName, account: signUpBankAccountNumber, confirmation: signUpConfirmAccountNumber, ifsc: signUpIfscCode, bankName: signUpBankName });
  const signupBankError = () => validateOptionalSignupBank(signupBankInput());
  const [scanReview, setScanReview] = useState<PassbookKey[]>([]);
  const signupEdits = useRef<BankManualEdits>({});
  const signupValues = { ...signupBankInput(), bankName: signUpBankName, branch: signUpBranch };
  const signupCurrent = useRef(signupValues); signupCurrent.current = signupValues;
  const changeSignupBank = (key: BankFormKey, value: string) => {
    signupEdits.current[key] = true;
    const setters = { holder: setSignUpAccountHolderName, account: setSignUpBankAccountNumber, confirmation: setSignUpConfirmAccountNumber, ifsc: setSignUpIfscCode, bankName: setSignUpBankName, branch: setSignUpBranch };
    setters[key](value);
    if (key === "account") setSignUpConfirmAccountNumber("");
    if (key === "ifsc") { if (!signupEdits.current.bankName) setSignUpBankName(""); if (!signupEdits.current.branch) setSignUpBranch(""); }
    setShowSignupBankErrors(false);
  };
  const signupDirectory = useCallback((entry: IfscEntry) => {
    if (signupCurrent.current.ifsc !== entry.ifsc) return;
    if (!signupEdits.current.bankName) setSignUpBankName(entry.bank);
    if (!signupEdits.current.branch) setSignUpBranch(entry.branch);
    setScanReview(prev => prev.filter(key => (key !== "bankName" && key !== "branch") || signupEdits.current[key]));
  }, []);
  const applySignupScan = (fields: PassbookFields) => {
    const next = mergeBankScan(signupCurrent.current, fields, signupEdits.current);
    setSignUpAccountHolderName(next.values.holder); setSignUpBankAccountNumber(next.values.account);
    setSignUpConfirmAccountNumber(next.values.confirmation); setSignUpIfscCode(next.values.ifsc);
    setSignUpBankName(next.values.bankName); setSignUpBranch(next.values.branch);
    setScanReview(prev => [...new Set([...next.review, ...prev.filter(key => signupEdits.current[key])])]); setShowSignupBankErrors(false);
    return next.values;
  };
  const goToSignupStepThree = () => {
    if (extractingPassbook || loading) return;
    if (!validOptionalUpi(signUpUpi)) { toast({ title: displayText(UPI_INVALID), variant: 'destructive' }); return; }
    if (signUpUpi.trim() && payoutOnboarding.data?.collect_worker_upi !== true) { toast({ title: displayText(UPI_COLLECTION_UNAVAILABLE), variant: 'destructive' }); return; }
    const error = signupBankError();
    if (error) {
      setShowSignupBankErrors(true);
      if (bankErrorField(error)) { setShowBankDetails(true); focusBankError(error, true); }
      return;
    }
    setShowSignupBankErrors(false);
    setSignUpStep(3);
  };

  const goToSignupStepTwo = () => {
    if (!canContinueSignup) {
      toast({
        title: displayText("Please fill basic details"),
        description: signUpServices.length === 0 ? "Select at least one service type" : "Name, phone, community, and service are required",
        variant: "destructive"
      });
      return;
    }
    setSignUpStep(2);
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

    // Demo mode: Auto-login for Play Store reviewers; it never requests an SMS OTP.
    if (signInPhone === "9999999999") {
      try {
        setLoading(true);
        const {
          data,
          error
        } = await supabase.auth.signInWithPassword({
          email: "demo@didisnow.app",
          password: "DemoPartner2025!"
        });
        if (error) throw error;
        if (!data.user) throw new Error("Demo login failed");

        // CRITICAL: Save JWT to native storage immediately for overlay functionality
        if (Capacitor.isNativePlatform() && AuthBridge && data.session?.access_token) {
          console.log('🔐 [Demo Auth] Saving JWT immediately...');
          try {
            await AuthBridge.saveToken({
              token: data.session.access_token
            });
            console.log('✅ [Demo Auth] JWT saved successfully');
          } catch (err) {
            console.error('❌ [Demo Auth] Failed to save JWT:', err);
          }
        }

        localStorage.setItem('demo_mode', 'true');
        toast({
          title: displayText("Demo Mode Activated"),
          description: displayText("Logged in as demo user for Play Store review")
        });
        navigate("/home");
        return;
      } catch (caught: unknown) {
        const error = caught instanceof Error ? caught : { message: String((caught as { message?: unknown })?.message ?? caught ?? "Error") };
        toast({
          title: displayText("Demo Login Error"),
          description: displayText(error.message),
          variant: "destructive"
        });
        return;
      } finally {
        setLoading(false);
        signInInFlightRef.current = false;
      }
    }

    setSignInIssue(null);
    // SECURITY: Validate phone number format before any server or OTP request.
    const validation = phoneSchema.safeParse(signInPhone);
    if (!validation.success) {
      toast({
        title: displayText("Invalid phone number"),
        description: validation.error.errors[0].message,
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
  const handleSignUpSendOtpInternal = async () => {
    if (extractingPassbook || loading) return;
    if (!canContinueSignup || !nameSchema.safeParse(signUpFullName).success || !phoneSchema.safeParse(signUpPhone).success) {
      toast({ title: displayText("Please fill all required fields"), variant: "destructive" }); return;
    }
    if (signupBankError()) { setSignUpStep(2); setShowSignupBankErrors(true); return; }
    try {
      setLoading(true);
      const phone = normalizePhone(signUpPhone);
      if (!validOptionalUpi(signUpUpi)) { toast({ title: displayText(UPI_INVALID), variant: 'destructive' }); setSignUpStep(2); return; }
      if (signUpUpi.trim() && !(await readPayoutOnboardingConfig())?.collect_worker_upi) { toast({ title: displayText(UPI_COLLECTION_UNAVAILABLE), variant: 'destructive' }); setSignUpStep(2); return; }
      // Already-registered numbers are refused by register_worker_v2 after the code
      // is verified (phone_already_registered); no signed-out number lookup.
      const validSignupServices = signUpServices.filter(service => SERVICES.some(item => item.value === service));
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw error;
      // Bank details stay in memory only; register_worker_v2 runs after OTP.
      { const bank = signupBankInput(); if (isBankInputEmpty(bank)) holdSignupBank(null); else holdSignupBank(bank, signUpPhone); }
      holdSignupUpi(signUpUpi, signUpPhone);
      setSignUpUpi('');
      localStorage.removeItem(AUTH_DRAFT_KEY);
      navigate("/otp-verify", {
        state: {
          phone: signUpPhone,
          mode: 'signup',
          signUpData: {
            fullName: signUpFullName.trim(),
            community: signUpCommunity,
            services: validSignupServices,
            cuisineTags: [],
            upiRequested: !!signUpUpi.trim(),
            bankRequested: !isBankInputEmpty(signupBankInput()),
          }
        }
      });
      toast({ title: displayText("OTP sent!"), description: displayText("Check your phone for the verification code") });
    } catch (caught: unknown) {
        const error = caught instanceof Error ? caught : { message: String((caught as { message?: unknown })?.message ?? caught ?? "Error") };
      toast({ title: displayText("Error"), description: displayText(error?.message ?? "Error"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };
  const handleSignInSendOtp = () => duringCriticalOperation(handleSignInSendOtpInternal);
  const handleSignUpSendOtp = () => duringCriticalOperation(handleSignUpSendOtpInternal);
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
            <Tabs value={activeTab} onValueChange={(value) => { if (!extractingPassbook) { setSignInIssue(null); if (value !== "signin") cancelSignInAttempt(); setActiveTab(value); } }} className="w-full">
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
                        onClick={() => {
                          if (extractingPassbook || loading) return;
                          if (stepNumber === 1) setSignUpStep(1);
                          if (stepNumber === 2) goToSignupStepTwo();
                          if (stepNumber === 3 && canContinueSignup) goToSignupStepThree();
                        }}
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
                    <p className="text-lg font-bold">{displayText("Step 1: Basic Details")}</p>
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

                  <Button onClick={goToSignupStepTwo} disabled={loading} className="h-12 w-full rounded-2xl text-base font-semibold">
                    {displayText("Continue")}
                  </Button>
                </div>
              )}

              {signUpStep === 2 && (() => {
                const bankValidationError = showSignupBankErrors ? signupBankError() : null;
                return <div className="min-w-0 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <Button type="button" variant="ghost" size="icon" onClick={() => setSignUpStep(1)} disabled={extractingPassbook || loading} className="h-11 w-11 shrink-0 -ml-2" aria-label={displayText("Back")}><ChevronLeft className="h-5 w-5" /></Button>
                    <p className="text-xs font-medium text-muted-foreground">{displayText("Step 2 of 3")}</p>
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-2xl font-semibold tracking-tight">{displayText("Receive your earnings")}</h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">{displayText("Add your bank account to receive payments directly.")}</p>
                  </div>
                  <BankSetupOptions disabled={loading || extractingPassbook} onSelect={mode => { if (mode !== "upi") requestAnimationFrame(() => document.getElementById(mode === "manual" ? "signup-acct-name" : "signup-bank-name")?.scrollIntoView({block:"center"})); }} />
                  <UpiRegistrationFields value={signUpUpi} onChange={setSignUpUpi} permitted={payoutOnboarding.data?.collect_worker_upi === true} disabled={loading || extractingPassbook} />
                  <PassbookScanCard onDetected={applySignupScan} onScanningChange={setExtractingPassbook} disabled={loading} />
                  <BankFields signup values={signupValues} onChange={changeSignupBank} review={scanReview} error={bankValidationError} onDirectory={signupDirectory} />
                  <BankSecurityNote />
                  <div className="space-y-2 pb-[env(safe-area-inset-bottom)] text-center">
                    <Button type="button" onClick={goToSignupStepThree} disabled={loading || extractingPassbook} className="h-12 w-full rounded-xl text-base font-semibold">
                      {displayText(isBankInputEmpty(signupBankInput()) ? "Continue" : "Save & Continue")}
                    </Button>
                    <Button type="button" variant="ghost" disabled={loading || extractingPassbook} className="h-11 w-full rounded-xl text-sm text-muted-foreground" onClick={() => { setSignUpUpi(''); clearSignupUpi(); setSignUpAccountHolderName(""); setSignUpBankAccountNumber(""); setSignUpConfirmAccountNumber(""); setSignUpIfscCode(""); setSignUpBankName(""); setSignUpBranch(""); setScanReview([]); signupEdits.current = {}; setShowSignupBankErrors(false); setSignUpStep(3); }}>{displayText("Skip for now")}</Button>
                    <p className="text-xs leading-relaxed text-muted-foreground">{displayText("Bank details are optional. You can add them now or later in Payment Details.")}</p>
                    {bankValidationError && !bankErrorField(bankValidationError) && <p role="alert" className="text-xs text-destructive">{displayText(bankValidationError)}</p>}
                  </div>
                </div>;
              })()}

              {signUpStep === 3 && (
                <div className="space-y-5 rounded-3xl border bg-card p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-lg font-bold">{displayText("Step 3: Confirm & Send OTP")}</p>
                      <p className="text-sm text-muted-foreground">{displayText("Check your details before verification.")}</p>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-2xl bg-muted/60 p-4 text-sm">
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">{displayText("Name")}</span><span className="text-right font-semibold">{signUpFullName || displayText("Not entered")}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">{displayText("Phone")}</span><span className="text-right font-semibold">{signUpPhone || displayText("Not entered")}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">{displayText("Community")}</span><span className="text-right font-semibold">{selectedCommunityName}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">{displayText("Service")}</span><span className="text-right font-semibold">{selectedServiceLabels.length ? selectedServiceLabels.join(", ") : displayText("Not selected")}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">{displayText("Payout")}</span><span className="text-right font-semibold">{signUpBankAccountNumber.length >= 4 ? `${displayText("Bank account")} ••••${signUpBankAccountNumber.slice(-4)}` : displayText("Bank account not added")}</span></div>
                    {signUpUpi.trim() && <p className="text-xs text-muted-foreground">{displayText('UPI ID (optional)')}: {displayText('Check your details before verification.')}</p>}
                    {isBankInputEmpty(signupBankInput()) && <p className="text-xs text-muted-foreground">{displayText("Your earnings are safe. Add your bank account to receive your earnings.")}</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Button type="button" variant="outline" onClick={() => setSignUpStep(2)} className="h-12 rounded-2xl">
                      <ChevronLeft className="mr-1 h-4 w-4" /> {displayText("Back")}
                    </Button>
                    <Button onClick={handleSignUpSendOtp} disabled={loading || !SECURE_BANK_ONBOARDING_ENABLED || !canContinueSignup} className="h-12 rounded-2xl font-semibold">
                      {loading ? t('auth.sending') : extractingPassbook ? displayText("Reading image...") : t('auth.sendOtp')}
                    </Button>
                  </div>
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
      <a href="tel:8008180018" className="w-full mt-4">
        <Button className="my-2 h-11 w-full rounded-full bg-success text-success-foreground text-sm font-semibold shadow-sm hover:bg-success/90">
          <Phone className="w-4 h-4 mr-2" />
          {displayText("Call manager")}
        </Button>
      </a>


      </div>
    </div>;
}