import { duringCriticalOperation } from "@/lib/criticalOperations";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useState, useEffect, useRef } from "react";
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
import maidServiceIcon from "@/assets/service-maid.png";
import bathroomServiceIcon from "@/assets/service-bathroom.png";
import { CommunityPicker } from "@/components/CommunityPicker";
import { SECURE_BANK_ONBOARDING_ENABLED, bankErrorField, holdSignupBank, isBankInputEmpty, validateOptionalSignupBank, type BankField } from "@/lib/bankOnboarding";
import { PassbookScanCard } from "@/components/bank/PassbookScanCard";
import { scanToForm, type PassbookFields } from "@/lib/passbookText";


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
const AUTH_DRAFT_KEY = "didi-worker-auth-draft-v1";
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

  // Sign Up state
  const [signUpFullName, setSignUpFullName] = useState("");
  const [signUpPhone, setSignUpPhone] = useState("");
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
      signUpFullName,
      signUpPhone,
      signUpCommunity,
      signUpServices,
    }));
  }, [
    activeTab,
    draftRestored,
    signInPhone,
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
  const [scanReview, setScanReview] = useState<string[]>([]);
  const applySignupScan = (fields: PassbookFields) => {
    setScanReview(["holder", "account", "ifsc", "bankName", "branch"].filter(key => !fields[key] || fields.confidence?.[key] === "review"));
    const result = scanToForm(fields);
    if (result.holder) setSignUpAccountHolderName(current => current || result.holder);
    if (result.account) {
      setSignUpBankAccountNumber(current => {
        const nextAccount = current || result.account;
        setSignUpConfirmAccountNumber(nextAccount === result.account ? result.confirmation : "");
        return nextAccount;
      });
    }
    if (result.ifsc) setSignUpIfscCode(current => current || result.ifsc);
    if (result.bankName) setSignUpBankName(current => current || result.bankName);
    if (result.branch) setSignUpBranch(current => current || result.branch);
    setShowSignupBankErrors(false);
  };
  const goToSignupStepThree = () => {
    if (extractingPassbook || loading) return;
    const error = signupBankError();
    if (error) {
      setShowSignupBankErrors(true);
      if (bankErrorField(error)) setShowBankDetails(true);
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
    if (!signInPhone) {
      toast({
        title: displayText("Please enter your phone number"),
        variant: "destructive"
      });
      return;
    }

    // Demo mode: Auto-login for Play Store reviewers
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

        // Set demo mode flag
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
      }
    }

    // SECURITY: Validate phone number format
    const validation = phoneSchema.safeParse(signInPhone);
    if (!validation.success) {
      toast({
        title: displayText("Invalid phone number"),
        description: validation.error.errors[0].message,
        variant: "destructive"
      });
      return;
    }
    try {
      setLoading(true);
      const phone = normalizePhone(signInPhone);

      // The server answers "is this number registered?" only for the caller's
      // own VERIFIED phone (contract 2026-11-26), so the check runs after the
      // code is entered (OtpVerify), never before.
      const {
        error
      } = await supabase.auth.signInWithOtp({
        phone
      });
      if (error) throw error;
      localStorage.removeItem(AUTH_DRAFT_KEY);

      // Navigate to OTP verification page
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
        const error = caught instanceof Error ? caught : { message: String((caught as { message?: unknown })?.message ?? caught ?? "Error") };
      toast({
        title: displayText("Error"),
        description: displayText(error.message),
        variant: "destructive"
      });
    } finally {
      setLoading(false);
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
      // Already-registered numbers are refused by register_worker_v2 after the code
      // is verified (phone_already_registered); no signed-out number lookup.
      const validSignupServices = signUpServices.filter(service => SERVICES.some(item => item.value === service));
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw error;
      // Bank details stay in memory only; register_worker_v2 runs after OTP.
      { const bank = signupBankInput(); if (isBankInputEmpty(bank)) holdSignupBank(null); else holdSignupBank(bank); }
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
  return <div className="safe-area-pt safe-area-pb min-h-screen flex items-start justify-center bg-gradient-to-br from-primary/5 to-primary/10 p-2 sm:items-center sm:p-4">
      <div className="w-full min-w-0 max-w-md space-y-3">
        {/* Guest Button - Top Right */}
        <div className="flex justify-end">
          <Button variant="ghost" size="icon" onClick={() => {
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

        <Card className="w-full min-w-0">
        <CardHeader className={activeTab === "signup" && signUpStep === 2 ? "p-3 pb-0" : "space-y-1"}>
          <div className={`flex justify-center ${activeTab === "signup" && signUpStep === 2 ? "mb-1" : "mb-4"}`}>
            <img src={didiPartnerLogo} alt="Didi Now Partner" className={activeTab === "signup" && signUpStep === 2 ? "h-14 w-14" : "h-24 w-24"} />
          </div>
          
          
        </CardHeader>
        <CardContent className={activeTab === "signup" && signUpStep === 2 ? "p-3 pt-2" : undefined}>
            <Tabs value={activeTab} onValueChange={(value) => { if (!extractingPassbook) setActiveTab(value); }} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">{t('auth.signIn')}</TabsTrigger>
              <TabsTrigger value="signup">{t('auth.signUp')}</TabsTrigger>
            </TabsList>

            {/* Sign In Tab */}
            <TabsContent value="signin" className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="signin-phone">{t('auth.phoneLabel')}</Label>
                <Input id="signin-phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={signInPhone} onChange={e => setSignInPhone(e.target.value)} maxLength={10} disabled={loading} />
              </div>

              <Button onClick={handleSignInSendOtp} disabled={loading || !signInPhone} className="w-full">
                {loading ? t('auth.sending') : t('auth.sendOtp')}
              </Button>
            </TabsContent>

            {/* Sign Up Tab */}
            <TabsContent value="signup" className={signUpStep === 2 ? "space-y-3" : "space-y-5"}>
              <div className={signUpStep === 2 ? "rounded-xl bg-primary/10 p-0.5" : "rounded-2xl bg-primary/10 p-1"}>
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
                    <Input id="signup-phone" type="tel" placeholder={t('auth.phonePlaceholder')} value={signUpPhone} onChange={e => setSignUpPhone(e.target.value)} maxLength={10} disabled={loading} className="h-12 rounded-2xl text-base" />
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
                const fieldError = (field: BankField) => bankErrorField(bankValidationError) === field ? bankValidationError : null;
                return (
                <div className="min-w-0 space-y-3">
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" size="icon" onClick={() => setSignUpStep(1)} disabled={extractingPassbook || loading} className="h-9 w-9 shrink-0" aria-label={displayText("Back")}>
                      <ChevronLeft className="h-5 w-5" />
                    </Button>
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold leading-tight">{displayText("Receive your earnings")}</h2>
                      <p className="text-xs text-muted-foreground">{displayText("Add your bank account now, or skip and add it later.")}</p>
                    </div>
                  </div>
                  <Button type="button" variant="outline" className="h-auto min-h-12 w-full justify-between gap-2 whitespace-normal text-left" aria-expanded={showBankDetails} disabled={loading || extractingPassbook} onClick={() => setShowBankDetails(value => !value)}>
                    <span className="flex min-w-0 items-center gap-2"><Landmark className="h-5 w-5 shrink-0" /><span>{displayText("Bank account")} <span className="text-xs text-primary">· {displayText("Recommended")}</span></span></span><ChevronDown className={`h-4 w-4 shrink-0 ${showBankDetails ? "rotate-180" : ""}`} />
                  </Button>
                  {showBankDetails && <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">{displayText("Receive your earnings directly in your bank account.")}</p>
                  <PassbookScanCard onDetected={applySignupScan} onScanningChange={setExtractingPassbook} disabled={loading} />
                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="signup-acct-name" className="text-sm">{displayText("Account Holder Name")}</Label>
                      <Input data-scan-review={scanReview.includes("holder") || undefined} id="signup-acct-name" className="data-[scan-review=true]:border-warning data-[scan-review=true]:ring-1 data-[scan-review=true]:ring-warning h-11 rounded-lg" value={signUpAccountHolderName} onChange={e => setSignUpAccountHolderName(e.target.value)} autoComplete="off" aria-invalid={!!fieldError("holder")} aria-describedby={fieldError("holder") ? "signup-acct-name-error" : undefined} />
                      {fieldError("holder") && <p id="signup-acct-name-error" role="alert" className="text-xs text-destructive">{displayText(fieldError("holder") ?? "")}</p>}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="signup-acct-no" className="text-sm">{displayText("Account Number")}</Label>
                      <Input data-scan-review={scanReview.includes("account") || undefined} id="signup-acct-no" className="data-[scan-review=true]:border-warning data-[scan-review=true]:ring-1 data-[scan-review=true]:ring-warning h-11 rounded-lg" inputMode="numeric" pattern="[0-9]*" maxLength={18} value={signUpBankAccountNumber} onChange={e => { setSignUpBankAccountNumber(e.target.value.replace(/\D/g, "")); setSignUpConfirmAccountNumber(""); }} autoComplete="off" aria-invalid={!!fieldError("account")} aria-describedby={fieldError("account") ? "signup-acct-no-error" : undefined} />
                      {fieldError("account") && <p id="signup-acct-no-error" role="alert" className="text-xs text-destructive">{displayText(fieldError("account") ?? "")}</p>}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="signup-acct-no-confirm" className="text-sm">{displayText("Confirm Account Number")}</Label>
                      <Input id="signup-acct-no-confirm" className="h-11 rounded-lg" inputMode="numeric" pattern="[0-9]*" maxLength={18} value={signUpConfirmAccountNumber} onChange={e => setSignUpConfirmAccountNumber(e.target.value.replace(/\D/g, ""))} onPaste={e => e.preventDefault()} autoComplete="off" aria-invalid={!!fieldError("confirmation")} aria-describedby={fieldError("confirmation") ? "signup-acct-no-confirm-error" : undefined} />
                      {fieldError("confirmation") && <p id="signup-acct-no-confirm-error" role="alert" className="text-xs text-destructive">{displayText(fieldError("confirmation") ?? "")}</p>}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="signup-ifsc" className="text-sm">{displayText("IFSC Code")}</Label>
                      <Input data-scan-review={scanReview.includes("ifsc") || undefined} id="signup-ifsc" className="data-[scan-review=true]:border-warning data-[scan-review=true]:ring-1 data-[scan-review=true]:ring-warning h-11 rounded-lg uppercase" maxLength={11} value={signUpIfscCode} onChange={e => setSignUpIfscCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} autoComplete="off" aria-invalid={!!fieldError("ifsc")} aria-describedby={fieldError("ifsc") ? "signup-ifsc-error" : undefined} />
                      {fieldError("ifsc") && <p id="signup-ifsc-error" role="alert" className="text-xs text-destructive">{displayText(fieldError("ifsc") ?? "")}</p>}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="signup-bank-name" className="text-sm">{displayText("Bank Name")}</Label>
                      <Input data-scan-review={scanReview.includes("bankName") || undefined} id="signup-bank-name" className="data-[scan-review=true]:border-warning data-[scan-review=true]:ring-1 data-[scan-review=true]:ring-warning h-11 rounded-lg" maxLength={80} value={signUpBankName} onChange={e => setSignUpBankName(e.target.value)} autoComplete="off" aria-invalid={!!fieldError("bankName")} aria-describedby={fieldError("bankName") ? "signup-bank-name-error" : undefined} />
                      {fieldError("bankName") && <p id="signup-bank-name-error" role="alert" className="text-xs text-destructive">{displayText(fieldError("bankName") ?? "")}</p>}
                    </div>
                    <div className="space-y-1"><Label htmlFor="signup-bank-branch">{displayText("Branch name")}</Label><Input data-scan-review={scanReview.includes("branch") || undefined} className="data-[scan-review=true]:border-warning" id="signup-bank-branch" value={signUpBranch} maxLength={100} onChange={e => setSignUpBranch(e.target.value)} autoComplete="off" /><p className="text-xs text-muted-foreground">{displayText("For your review only; not submitted to the bank.")}</p></div>
                  </div>
                  </div>}
                  <p className="text-sm text-muted-foreground">{displayText("Bank details are optional. You can add them now or later in Payment Details.")}</p>
                  {/* Normal-flow actions stay clear of the mobile keyboard and safe area. */}
                  <div className="sticky bottom-0 z-10 space-y-1 bg-card pt-2 pb-[env(safe-area-inset-bottom)] text-center">
                    <Button
                      type="button"
                      onClick={goToSignupStepThree}
                      disabled={loading || extractingPassbook}
                      className="h-11 w-full rounded-lg text-base font-semibold"
                    >
                      {displayText(isBankInputEmpty(signupBankInput()) ? "Skip for now" : "Save & Continue")}
                    </Button>
                    {showSignupBankErrors && signupBankError() && !bankErrorField(signupBankError()) && <p role="alert" className="text-xs text-destructive">{displayText(signupBankError() ?? "")}</p>}
                  </div>
                </div>
                );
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