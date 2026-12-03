import { UPI_STATE_TEXT, upiState } from "@/lib/upiPayoutPolicy";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { useNavigate, useSearchParams } from "react-router-dom";
import { clearSignupUpi, peekSignupUpi } from "@/lib/bankOnboarding";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Landmark, Pencil, RefreshCw } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useBankDetails } from "@/hooks/useBankDetails";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { canSubmitBank, failureReasonText, isBankCorrectionRequired, type BankDetails } from "@/lib/bankSelfService";
import { BankDetailsForm } from "@/components/bank/BankDetailsForm";
import { BankStatusBadge } from "@/components/bank/BankStatusBadge";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatIstDateTime, readMyPayoutV2Status, saveMyUpi, type PayoutV2Status } from "@/lib/payoutV2Status";

/**
 * Bank details from Admin's `get_my_bank_details`; form only when the server's
 * `can_edit` allows it. Display only — never blocks any booking step.
 */
export default function AccountDetails() {
  useWorkerLanguage();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { bank, loading, refetch } = useBankDetails(user?.id);
  const v2Key = ["payout-v2-status", user?.id ?? "none"];
  const { data: v2 = null } = useQuery<PayoutV2Status | null>({
    queryKey: v2Key, queryFn: () => readMyPayoutV2Status(), enabled: !!user?.id,
    staleTime: 0, gcTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true,
    refetchOnReconnect: true, refetchInterval: 60_000,
  });
  const [editing, setEditing] = useState(false);
  const [params] = useSearchParams();
  const setupRequired = params.get("setup") === "required";
  const [upi, setUpi] = useState(() => (setupRequired ? peekSignupUpi() : ""));
  const [savingUpi, setSavingUpi] = useState(false);
  const [upiRejected, setUpiRejected] = useState(false);
  useEffect(() => { if (user?.id) void queryClient.invalidateQueries({ queryKey: ["payout-v2-status", user.id] }); }, [user?.id, bank, queryClient]);
  useEffect(() => { if (params.get("edit") === "bank" && canSubmitBank(bank)) setEditing(true); }, [params, bank]);
  useEffect(() => { setEditing(false); }, [user?.id]);
  const onSaveUpi = async (value: string) => {
    setSavingUpi(true);
    const r = await saveMyUpi(value);
    setSavingUpi(false);
    setUpiRejected(r.ok === false && r.error === "invalid_upi");
    if (r.ok === false) { toast.error(displayText(r.error === "invalid_upi" ? "Please enter a valid UPI ID" : "Could not save. Please try again.")); return; }
    queryClient.setQueryData(v2Key, r.status); setUpi(""); clearSignupUpi();
    toast.success(displayText(value.trim() ? "UPI ID saved." : "UPI ID removed."));
  };
  const status = bank?.status ?? null;
  const correctionRequired = isBankCorrectionRequired(v2?.holdReason);
  const setup = correctionRequired && bank ? "correction" : bank?.setup ?? null;
  const onSubmitted = async (next: BankDetails | null) => {
    setEditing(false);
    toast.success(displayText("Bank details saved."));
    if (next) queryClient.setQueryData(["my-bank-details", user?.id ?? "none"], next);
    await Promise.all([refetch(), ...["payout-readiness", "payout-v2-status", "payout-programme-summary", "imps-earnings", "imps-payout-history"].map(key => queryClient.invalidateQueries({ queryKey: [key] }))]);
  };
  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="bg-card border-b sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => navigate(-1)} aria-label={displayText("Back")}><ArrowLeft className="h-5 w-5" /></Button>
          <h1 className="text-xl font-semibold">{displayText("Payment Details")}</h1>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-5 space-y-5">
        {setupRequired && (() => { const done = !!(v2?.maskedUpiId || v2?.maskedBankAccount || (bank && bank.setup !== "none")); return (
          <div role={done ? "status" : "alert"} data-testid="payment-setup-recovery" className={`rounded-xl border p-3 space-y-2 text-sm ${done ? "border-primary/40" : "border-destructive/40 text-destructive"}`}>
            <p className="font-medium">{displayText(done ? "Payment method saved." : "Your payment method was not saved. Save a UPI ID or bank account to finish setup.")}</p>
            {done && <Button className="w-full" onClick={() => navigate("/availability?from=signup", { replace: true })}>{displayText("Continue")}</Button>}
          </div>); })()}
        <section className="space-y-3 border-b pb-4">
          {!v2 && <p role="status" className="text-sm text-muted-foreground">{displayText("We could not check your payout status. Please try again.")}</p>}
          {v2 && <div className="space-y-2" data-testid="payout-v2-status">
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">{displayText("Payout mode")}</span><span className="font-medium">{displayText(v2.payoutMode === "instant" ? "Instant payouts" : v2.payoutMode === "daily" ? "Daily payout" : "On hold")}</span></div>
            {v2.payoutMode === "instant" && !v2.bankEligible && <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">{displayText("Instant UPI payouts used")}</span><span className="font-medium">{v2.successfulInstantCount} / {v2.instantLimit}</span></div>}
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">{displayText("Next expected payout")}</span><span className="font-medium text-right">{displayText(v2.nextExpectedPayout === "After bank verification and registration" ? "After bank registration with Cashfree" : v2.nextExpectedPayout)}</span></div>
            {v2.cashfreeExecutionEnabled && v2.payoutMode === "instant" && v2.bankEligible && <p className="text-xs text-muted-foreground" data-testid="execution-instant">{displayText("Sent right after each completed booking")} · {displayText("scheduled processing time, not a guarantee of bank credit")}</p>}
            {v2.cashfreeExecutionEnabled && v2.payoutMode === "daily" && v2.bankEligible && <p className="text-xs text-muted-foreground">{displayText("Next daily cycle")}: {formatIstDateTime(v2.nextScheduledPayoutAt)} IST · {displayText("scheduled processing time, not a guarantee of bank credit")}</p>}
            {v2.holdReason && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText(v2.holdReason)}</p>}
            {correctionRequired && bank && canSubmitBank(bank) && !editing && <Button variant="outline" className="w-full min-h-11 h-auto py-2 whitespace-normal" onClick={() => { setEditing(true); requestAnimationFrame(() => document.getElementById("bank-edit")?.scrollIntoView({ behavior: "smooth", block: "start" })); }}>{displayText("Fix bank details")}</Button>}
            {!v2.cashfreeExecutionEnabled && <p data-testid="execution-off" className="text-xs text-muted-foreground">{displayText("Payouts are not being sent yet. Your earnings are safe.")}</p>}
          </div>}
          <div className="space-y-2 pt-2">
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">{displayText("UPI ID")}</span><span className="break-all font-medium" data-testid="upi-masked">{v2?.maskedUpiId ?? displayText("Not added")}</span></div>
            <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted-foreground">{displayText("UPI status")}</span><span className={`font-medium text-right ${upiRejected ? "text-destructive" : ""}`} data-testid="upi-state">{displayText(UPI_STATE_TEXT[upiState(v2?.maskedUpiId ?? null, !!v2?.upiExecutionEnabled, upiRejected)])}</span></div>
            {v2 && <div className="flex gap-2">
              <Input value={upi} onChange={e => setUpi(e.target.value)} placeholder="name@bank" aria-label={displayText("UPI ID")} maxLength={255} autoCapitalize="none" autoCorrect="off" />
              <Button disabled={savingUpi || !upi.trim()} onClick={() => void onSaveUpi(upi)}>{displayText("Save")}</Button>
            </div>}
            {v2?.maskedUpiId && <Button variant="ghost" size="sm" disabled={savingUpi} onClick={() => void onSaveUpi("")}>{displayText("Remove UPI ID")}</Button>}
          </div>
        </section>
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 shrink-0 rounded-2xl bg-primary/15 text-primary flex items-center justify-center"><Landmark className="h-6 w-6" /></div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap"><h2 className="font-semibold">{displayText("Bank account")}</h2>{setup && <BankStatusBadge setup={setup} eligible={bank?.payoutEligible} />}</div>
            <p className="text-sm text-muted-foreground">{displayText("Didi Now sends your payouts to this bank account.")}</p>
          </div>
        </div>

        {!loading && !bank && <div className="space-y-3"><p role="status" className="text-sm text-muted-foreground">{displayText("We could not check your bank status. Please try again.")}</p><Button variant="outline" onClick={() => void refetch()}>{displayText("Try again")}</Button></div>}

        {setup === "correction" && <div role="alert" className="space-y-1 text-sm text-destructive" data-testid="bank-failure-reason"><p>{displayText("Please correct your bank details to receive your earnings.")}</p><p>{displayText(v2?.holdReason ?? failureReasonText(bank?.failureReason ?? null))}</p></div>}
        {setup === "saved" && <p className="text-sm text-muted-foreground">{displayText("Your bank details are being registered. Your earnings will be processed once registration is complete.")}</p>}

        {bank && status !== "none" && (
          <Card className="p-4 rounded-lg space-y-3" data-testid="bank-status">
            {bank.accountHolderName && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("Account holder name")}</span><span className="font-medium text-right break-words">{bank.accountHolderName}</span></div>}
            {bank.bankName && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("Bank name")}</span><span className="font-medium text-right break-words">{bank.bankName}</span></div>}
            {bank.accountNumberMasked && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("Account")}</span><span className="font-medium tracking-wider" data-testid="bank-masked">•••• {bank.accountNumberMasked.slice(-4)}</span></div>}
            {bank.ifsc && <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText("IFSC code")}</span><span className="font-medium">{bank.ifsc}</span></div>}
            {setup !== "correction" && <p className="text-sm" data-testid="bank-setup-message">{displayText(bank.payoutEligible ? "Registered with Cashfree" : "Cashfree registration is being checked. Your earnings are safe.")}</p>}
            {bank.registrationError && setup !== "correction" && <p className="text-sm text-muted-foreground break-words">{displayText(failureReasonText(bank.registrationError))}</p>}
            {bank.manualApprovalRequired && <p className="text-sm text-muted-foreground">{displayText("This account needs a provider safety review.")}</p>}
          </Card>
        )}

        {bank && status !== "none" && !editing && <Button variant="outline" className="w-full min-h-12 h-auto py-3 whitespace-normal" disabled={!canSubmitBank(bank)} onClick={() => setEditing(true)}><Pencil className="mr-2 h-4 w-4 shrink-0" />{displayText("Edit Bank Account Details")}</Button>}
        {canSubmitBank(bank) && bank && (editing || status === "none") && <div id="bank-edit" className="scroll-mt-20"><BankDetailsForm initialBank={status !== "none" ? bank : undefined} onCancel={status !== "none" ? () => setEditing(false) : undefined} onSubmitted={(next) => void onSubmitted(next)} onBankChanged={(next) => { queryClient.setQueryData(["my-bank-details", user?.id ?? "none"], next); void refetch(); }} /></div>}
        {bank && !canSubmitBank(bank) && status !== "none" && <p role="status" className="text-sm text-muted-foreground">{displayText("The payment service currently does not allow changes to this bank account.")}</p>}
        {bank && <Button variant="ghost" className="w-full h-11" onClick={() => void refetch()}><RefreshCw className="mr-2 h-4 w-4" />{displayText("Refresh bank status")}</Button>}
      </main>
    </div>
  );
}
