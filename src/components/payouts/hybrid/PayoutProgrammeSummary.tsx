/**
 * Instant-payout progress, daily payout schedule and pending earnings — read
 * only from the Admin `get_my_payout_summary()` RPC. Renders nothing on any
 * failure or malformed response; never calculates counts or amounts.
 */
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { Button } from "@/components/ui/button";
import { createHybridPayoutClient, summaryToDailyView, summaryToInstantView, type HybridPayoutClient } from "@/lib/hybridPayoutApi";
import { UpiPayoutPolicyCard } from "./UpiPayoutPolicyCard";
import { readMyPayoutV2Status } from "@/lib/payoutV2Status";
import { DailyPayoutSchedule, InstantPayoutProgress, PendingEarningsCard } from "./HybridPayoutCards";

const liveClient = createHybridPayoutClient(undefined, true);

export function PayoutProgrammeSummary({ accountId, hasSavedUpi = false, client = liveClient }: { accountId: string; hasSavedUpi?: boolean; client?: HybridPayoutClient }) {
  useWorkerLanguage();
  const navigate = useNavigate();
  const { data: summary, isError, isPending, refetch } = useQuery({
    queryKey: ["payout-programme-summary", accountId],
    queryFn: () => client.getSummary(),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
    gcTime: 0,
  });
  const { data: v2 } = useQuery({ queryKey: ["payout-v2-status", accountId], queryFn: () => readMyPayoutV2Status(), staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 });
  if (isError) return <div role="alert" className="space-y-2"><p className="text-sm text-muted-foreground">{displayText("Couldn't load your payouts. Please try again.")}</p><Button variant="outline" onClick={() => void refetch()}>{displayText("Try again")}</Button></div>;
  if (!summary) return isPending ? <p className="text-sm text-muted-foreground">{displayText("Loading...")}</p> : null;
  const daily = summaryToDailyView(summary);
  const bankReady = v2 ? v2.bankEligible : !!summary.readiness?.ready;
  if (summary.upiProgramme && !bankReady) return <UpiPayoutPolicyCard upi={summary.upiProgramme} maskedUpiId={v2?.maskedUpiId ?? null} holdReason={v2?.holdReason ?? null} bankAdded={!!(v2?.maskedBankAccount || summary.readiness?.hasBankDetails)} bankReady={bankReady} pendingInr={summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout} nextPayout={v2?.nextExpectedPayout || null} dailyTimeIst={summary.nextSettlement?.timeIst ?? null} />;
  return (
    <section className="space-y-3" data-testid="payout-programme-summary">
      {summary.payoutMode === "instant"
        ? <InstantPayoutProgress {...summaryToInstantView(summary)} />
        : <DailyPayoutSchedule {...daily} />}
      {summary.payoutMode === "instant" && summary.nextSettlement && daily.settlementAmount ? <DailyPayoutSchedule {...daily} /> : null}
      <PendingEarningsCard today={summary.today.earnedInr} awaiting={summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout} processing={summary.totalsInr.processing} paid={summary.totalsInr.paid} />
      {summary.totalsInr.held > 0 && <div className="space-y-2 border-l-2 border-warning pl-3" data-testid="held-earnings">
        <p className="text-sm font-semibold">{displayText("Held earnings")}: ₹{summary.totalsInr.held}</p>
        <p className="text-xs text-muted-foreground">{displayText("Your held earnings remain unpaid. Check Payment Details and each payout for the reason.")}</p>
        <Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Payment Details")}</Button>
      </div>}
      {summary.readiness && <div className="space-y-2 text-sm">
        <p>{displayText("Current payment method")}: {displayText(summary.readiness.hasBankDetails ? "Bank account" : hasSavedUpi ? "UPI — payouts not available" : "No supported payout method")}</p>
        <p>{displayText("Payout eligibility")}: {displayText(summary.readiness.ready ? "Ready for bank payouts" : "Earnings awaiting payout setup")}</p>
        {!summary.readiness.hasBankDetails && <><p className="text-xs text-muted-foreground">{displayText(hasSavedUpi ? "Your earnings are safe. UPI payouts are not available yet. Add your bank account to receive your earnings." : "Add your bank account to receive your earnings.")}</p><Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Add bank details")}</Button></>}
        {summary.readiness.hasBankDetails && !summary.readiness.beneficiaryRegistered && <p className="text-xs text-muted-foreground">{displayText("Your bank details are being registered. Your earnings will be processed once registration is complete.")}</p>}
      </div>}
      {!summary.bankPayoutsActive && (
        <p className="text-xs text-muted-foreground" data-testid="manual-mode-note">
          {displayText("Automatic bank payouts are currently paused. Your earnings remain recorded.")}
        </p>
      )}
    </section>
  );
}
