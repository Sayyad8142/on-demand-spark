import { displayText, useWorkerLanguage } from "@/i18n/display";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Landmark, Pencil, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useBankDetails } from "@/hooks/useBankDetails";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { canSubmitBank, failureReasonText, requestSharedBankVerification, type BankDetails } from "@/lib/bankSelfService";
import { BankSetupOptions } from "@/components/bank/BankSetupOptions";
import { BankVerificationReadiness } from "@/components/bank/BankVerificationPanel";
import type { PayoutReadiness as VerificationReadiness } from "@/lib/bankVerification";
import { BankDetailsForm } from "@/components/bank/BankDetailsForm";
import { BankStatusBadge } from "@/components/bank/BankStatusBadge";
import { useEffect, useState } from "react";
import { usePayoutInfoV1 } from "@/hooks/usePayoutInfoV1";
import { bankStatusText, codedPayoutDisplay } from "@/lib/payoutInfoV1";
import { PayoutStatusBadge } from "@/components/payouts/PayoutStatusBadge";
import { canShowPayoutSchedule, formatIstDateTime, readMyPayoutV2Status, type PayoutV2Status } from "@/lib/payoutV2Status";
import { refreshPayoutReads } from "@/lib/payoutRefresh";
import { payoutProviderText } from "@/lib/payoutProvider";
import { payoutHoldDisplay } from "@/lib/payoutHoldDisplay";
import { usePayoutOnboardingConfig } from '@/hooks/usePayoutOnboardingConfig';
import { showTemporaryUpiNotice, UPI_CONFIRMATION_FAILED } from '@/lib/upiOnboarding';
import { TemporaryUpiHoldNotice } from '@/components/payouts/TemporaryUpiHoldNotice';
import { UpiDetailsEditor } from '@/components/payouts/UpiDetailsEditor';

/**
 * Bank details from Admin's `get_my_bank_details`; form only when the server's
 * `can_edit` allows it. Display only — never blocks any booking step.
 */
export default function AccountDetails() {
  useWorkerLanguage();
  const navigate = useNavigate();
  const { user } = useAuth();
  const onboarding = usePayoutOnboardingConfig(user?.id);
  const queryClient = useQueryClient();
  const { bank, loading, refetch } = useBankDetails(user?.id);
  const { data: info } = usePayoutInfoV1(user?.id);
  const latest = info?.items[0];
  const latestView = latest ? codedPayoutDisplay(latest) : null;
  const v2Key = ["payout-v2-status", user?.id ?? "none"];
  const { data: v2 = null } = useQuery<PayoutV2Status | null>({
    queryKey: v2Key, queryFn: () => readMyPayoutV2Status(), enabled: !!user?.id,
    staleTime: 0, gcTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true,
    refetchOnReconnect: true, refetchInterval: 60_000,
  });
  const [editing, setEditing] = useState(false);
  const [verificationReadiness, setVerificationReadiness] = useState<VerificationReadiness | null>(null);
  const [params] = useSearchParams();
  const setupRequired = params.get("setup") === "required";
  useEffect(() => { if (user?.id) void queryClient.invalidateQueries({ queryKey: ["payout-v2-status", user.id] }); }, [user?.id, bank, queryClient]);
  useEffect(() => { if (params.get("edit") === "bank" && canSubmitBank(bank)) setEditing(true); }, [params, bank]);
  useEffect(() => { setEditing(false); setVerificationReadiness(null); }, [user?.id]);
  const status = bank?.status ?? null;
  const showingBankForm = canSubmitBank(bank) && !!bank && (editing || status === "none");
  const holdDisplay = payoutHoldDisplay(v2?.holdReason);
  const scheduleAllowed = canShowPayoutSchedule(v2);
  const temporaryHold = showTemporaryUpiNotice(onboarding.data, v2);
  const openBank = () => { if (canSubmitBank(bank)) setEditing(true); requestAnimationFrame(() => document.getElementById('bank-edit')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const correctionRequired = holdDisplay.bankCorrection;
  const setup = correctionRequired && bank ? "correction" : bank?.setup ?? null;
  const [requesting, setRequesting] = useState(false);
  const onRequestShared = async () => {
    if (!window.confirm(displayText("I confirm the account holder has allowed me to receive my Didi Now payouts in this bank account."))) return;
    setRequesting(true);
    const outcome = await requestSharedBankVerification();
    setRequesting(false);
    if (outcome === "requested" || outcome === "already_requested") toast.success(displayText("Verification requested."));
    else toast.error(displayText(outcome === "not_eligible" || outcome === "not_available" ? "Shared account verification is not available for this account. Please add another bank account." : "Could not reach Didi Now. Please try again."));
    await refetch();
  };
  const onSubmitted = async (next: BankDetails | null) => {
    setEditing(false);
    toast.success(displayText("Bank details saved."));
    if (next) queryClient.setQueryData(["my-bank-details", user?.id ?? "none"], next);
    await Promise.all([refetch(), refreshPayoutReads(queryClient)]);
  };
  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="bg-card border-b sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => navigate(-1)} aria-label={displayText("Back")}><ArrowLeft className="h-5 w-5" /></Button>
          <h1 className="text-xl font-semibold">{displayText("Payment Details")}</h1>
        </div>
      </header>
      <main className={`${showingBankForm ? "max-w-md" : "max-w-2xl"} mx-auto px-5 py-5 space-y-5`}>
        {temporaryHold && user && <TemporaryUpiHoldNotice key={`hold-${user.id}`} accountId={user.id} pending={v2?.totals.pending} held={v2?.totals.held} onUpdateBank={openBank} />}
        {params.get('upi') === 'retry' && <p role="status" className="text-sm">{displayText(UPI_CONFIRMATION_FAILED)}</p>}
        {user && <BankVerificationReadiness key={`readiness-${user.id}`} accountId={user.id} onRead={setVerificationReadiness} />}
        <BankSetupOptions key={`bank-options-${user?.id}`} accountId={user?.id} onChanged={() => { void refetch(); }} onSelect={mode => { if (mode !== "upi" && canSubmitBank(bank)) { setEditing(true); requestAnimationFrame(() => document.getElementById(mode === "scan" ? "bank-edit" : "bank-holder")?.scrollIntoView({block:"center"})); } }} />
        {user && <UpiDetailsEditor key={`upi-${user.id}`} accountId={user.id} />}
        {showingBankForm ? <>
          <div id="bank-edit" className="scroll-mt-20"><BankDetailsForm key={user?.id ?? "none"} initialBank={status !== "none" ? bank : undefined} onCancel={status !== "none" ? () => setEditing(false) : undefined} onSubmitted={(next) => void onSubmitted(next)} onBankChanged={(next) => { queryClient.setQueryData(["my-bank-details", user?.id ?? "none"], next); void refetch(); }} /></div>
          {setupRequired && <Button variant="ghost" className="h-11 w-full" onClick={() => navigate("/availability?from=signup", { replace: true })}>{displayText("Skip for now")}</Button>}
        </> : <>
        {setupRequired && <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{displayText("You can add your bank account later and continue setting up your working hours.")}</p>
          <Button className="w-full" onClick={() => navigate("/availability?from=signup", { replace: true })}>{displayText("Continue")}</Button>
        </div>}
        <section className="space-y-3 border-b pb-4">
          {!verificationReadiness && !v2 && <p role="status" className="text-sm text-muted-foreground">{displayText("We could not check your payout status. Please try again.")}</p>}
          {!verificationReadiness && v2 && <div className="space-y-2" data-testid="payout-v2-status">
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">{displayText("Payout mode")}</span><span className="font-medium">{displayText(!v2.bankEligible ? "On hold" : v2.payoutMode === "instant" ? "Instant payout" : v2.payoutMode === "daily" ? "Daily payout" : "On hold")}{v2.bankEligible && v2.payoutMode !== "held" && v2.transferMethod ? ` · ${displayText(v2.transferMethod)}` : ""}</span></div>
            {scheduleAllowed && v2.nextExpectedPayout && <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">{displayText("Next expected payout")}</span><span className="font-medium text-right">{displayText(v2.nextExpectedPayout)}</span></div>}
            {payoutProviderText(v2.provider) && <p className="text-sm">{displayText("Payment provider")}: {payoutProviderText(v2.provider)}</p>}
            <p className="text-sm" data-testid="imps-counter">{displayText("Instant payouts completed")}: {v2.successfulInstantCount}/{v2.instantLimit} · {displayText("Being sent")}: {v2.reservedCount} · {displayText("Remaining")}: {v2.remainingAllowance}</p>
            {scheduleAllowed && v2.payoutMode === "instant" && v2.bankEligible && <p className="text-xs text-muted-foreground" data-testid="execution-instant">{displayText("Eligible instant payouts are queued after booking completion")} · {displayText("scheduled processing time, not a guarantee of bank credit")}</p>}
            {scheduleAllowed && v2.payoutMode === "daily" && v2.bankEligible && v2.nextScheduledPayoutAt && <p className="text-xs text-muted-foreground">{displayText("Next daily cycle")}: {formatIstDateTime(v2.nextScheduledPayoutAt)} IST · {displayText("scheduled processing time, not a guarantee of bank credit")}</p>}
            {!temporaryHold && (() => { const holdText = holdDisplay.text || (info ? bankStatusText(info.bankStatusCode) : null); return (holdText || !v2.bankEligible) && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText(holdText ?? "Earnings are held until you add a bank account.")}</p>; })()}
            {latest && latestView && <div className="space-y-1 rounded-lg border p-2.5 text-xs" data-testid="latest-payout">
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">₹{latest.amountInr}</span><PayoutStatusBadge state={latestView.state} label={latestView.label} /></div>
              <p className="text-muted-foreground">{displayText(latestView.hint)}{scheduleAllowed && latest.scheduledAt && latestView.status === "scheduled" ? ` · ${formatIstDateTime(latest.scheduledAt)} IST` : ""}</p>
              <p className="text-muted-foreground">{displayText("Sent to")}: {latest.destinationRecorded && latest.destination ? [latest.destination.bankName, latest.destination.maskedAccount].filter(Boolean).join(" ") || displayText("Not recorded") : displayText("Not recorded")}</p>
              {payoutProviderText(latest.provider) && <p className="text-muted-foreground">{displayText("Payment provider")}: {payoutProviderText(latest.provider)}</p>}
              {latest.transferMethod && <p className="text-muted-foreground">{displayText(latest.transferMethodRequested ? "Requested transfer method" : "Transfer method")}: {displayText(latest.transferMethod)}</p>}
              {scheduleAllowed && latest.nextRetryAt && latestView.status === "retry_scheduled" && <p className="text-muted-foreground">{displayText("Next retry")}: {formatIstDateTime(latest.nextRetryAt)} IST</p>}
              {latest.paidAt && latestView.state === "paid" && <p className="text-muted-foreground">{displayText("Payment date")}: {formatIstDateTime(latest.paidAt)} IST</p>}
              {latestView.state === "paid" && latest.bankReference && <p className="break-all text-muted-foreground">{displayText("UTR")}: {latest.bankReference}</p>}
              {latest.reference && latest.reference !== latest.bankReference && <p className="break-all text-muted-foreground">{displayText("Reference No.")} {latest.reference}</p>}
            </div>}
            {correctionRequired && bank && canSubmitBank(bank) && !editing && <Button variant="outline" className="w-full min-h-11 h-auto py-2 whitespace-normal" onClick={() => { setEditing(true); requestAnimationFrame(() => document.getElementById("bank-edit")?.scrollIntoView({ behavior: "smooth", block: "start" })); }}>{displayText("Fix bank details")}</Button>}
            {!v2.executionEnabled && <p data-testid="execution-off" className="text-xs text-muted-foreground">{displayText("Payouts are not being sent yet. Your earnings are safe.")}</p>}
          </div>}
          <p className="text-sm text-muted-foreground">{displayText("Your payout provider and transfer method are confirmed by Didi Now. Saving bank details does not start a payout.")}</p>
        </section>
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 shrink-0 rounded-2xl bg-primary/15 text-primary flex items-center justify-center"><Landmark className="h-6 w-6" /></div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap"><h2 className="font-semibold">{displayText("Bank account")}</h2>{setup && <BankStatusBadge setup={setup} eligible={verificationReadiness?.ready ?? bank?.payoutEligible} />}</div>
            <p className="text-sm text-muted-foreground">{displayText("Didi Now sends your payouts to this bank account.")}</p>
          </div>
        </div>

        {!loading && !bank && <div className="space-y-3"><p role="status" className="text-sm text-muted-foreground">{displayText("We could not check your bank status. Please try again.")}</p><Button variant="outline" onClick={() => void refetch()}>{displayText("Try again")}</Button></div>}

        {setup === "correction" && <div role="alert" className="space-y-1 text-sm text-destructive" data-testid="bank-failure-reason"><p>{displayText("Please correct your bank details to receive your earnings.")}</p><p>{displayText(holdDisplay.text ?? failureReasonText(bank?.failureReason ?? null))}</p></div>}
        {setup === "shared" && <div role="status" className="space-y-1 text-sm" data-testid="bank-shared"><p>{displayText("This bank account is already registered. You can update your bank details or request verification to use this account.")}</p></div>}
        {setup === "shared_requested" && <p role="status" className="text-sm text-muted-foreground" data-testid="bank-shared-requested">{displayText("Verification in progress. Didi Now will check this shared bank account. Your earnings are safe.")}</p>}
        {setup === "shared" && bank?.sharedVerificationAvailable && <Button variant="outline" className="w-full min-h-12 h-auto py-3 whitespace-normal" disabled={requesting} onClick={() => void onRequestShared()}><ShieldCheck className="mr-2 h-4 w-4 shrink-0" />{displayText("Request Shared Account Verification")}</Button>}
        {setup === "saved" && <p className="text-sm text-muted-foreground">{displayText("Your bank details are being registered. Your earnings will be processed once registration is complete.")}</p>}

        {bank && status !== "none" && (
          <Card className="p-4 rounded-lg space-y-3" data-testid="bank-status">
            {bank.accountHolderName && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("Account holder name")}</span><span className="font-medium text-right break-words">{bank.accountHolderName}</span></div>}
            {bank.bankName && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("Bank name")}</span><span className="font-medium text-right break-words">{bank.bankName}</span></div>}
            {bank.accountNumberMasked && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("Account")}</span><span className="font-medium tracking-wider" data-testid="bank-masked">•••• {bank.accountNumberMasked.slice(-4)}</span></div>}
            {bank.ifsc && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("IFSC code")}</span><span className="font-medium">{bank.ifsc}</span></div>}
            {setup !== "correction" && setup !== "shared" && setup !== "shared_requested" && <p className="text-sm" data-testid="bank-setup-message">{displayText((verificationReadiness?.ready ?? bank.payoutEligible) ? "Ready for bank payouts" : "Bank registration is being checked. Your earnings are safe.")}</p>}

          </Card>
        )}

        {bank && status !== "none" && !editing && <Button variant="outline" className="w-full min-h-12 h-auto py-3 whitespace-normal" disabled={!canSubmitBank(bank)} onClick={() => setEditing(true)}><Pencil className="mr-2 h-4 w-4 shrink-0" />{displayText("Edit Bank Account Details")}</Button>}
        {bank && !canSubmitBank(bank) && status !== "none" && <p role="status" className="text-sm text-muted-foreground">{displayText(setup === "shared" || setup === "shared_requested" ? "Bank changes for this account will open after the Didi Now update. Your earnings are safe." : "The payment service currently does not allow changes to this bank account.")}</p>}
        {bank && <Button variant="ghost" className="w-full h-11" onClick={() => void Promise.all([refetch(), refreshPayoutReads(queryClient)])}><RefreshCw className="mr-2 h-4 w-4" />{displayText("Refresh bank status")}</Button>}
        </>}
      </main>
    </div>
  );
}
