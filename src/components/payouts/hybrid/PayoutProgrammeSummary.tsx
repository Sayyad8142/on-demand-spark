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
import { readMyPayoutV2Status } from "@/lib/payoutV2Status";
import { UpiPayoutPolicyCard } from "./UpiPayoutPolicyCard";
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
  const bankReady = v2?.bankEligible ?? (summary.readiness?.ready === true && summary.readiness.beneficiaryRegistered);
  const daily = summaryToDailyView(summary);
  return (
    <section className="space-y-3" data-testid="payout-programme-summary">
      {summary.upiProgramme && !bankReady && (
        <UpiPayoutPolicyCard upi={summary.upiProgramme} maskedUpiId={v2?.maskedUpiId ?? null} holdReason={v2?.holdReason ?? null}
          bankAdded={summary.readiness?.hasBankDetails === true} bankReady={false}
          pendingInr={summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout} nextPayout={v2?.nextExpectedPayout || null}
          dailyTimeIst={summary.nextSettlement?.timeIst ?? null} />
      )}
      {summary.payoutMode === "instant" && bankReady
        ? <InstantPayoutProgress {...summaryToInstantView(summary)} />
        : <DailyPayoutSchedule {...daily} />}
      {summary.payoutMode === "instant" && bankReady && summary.nextSettlement && daily.settlementAmount ? <DailyPayoutSchedule {...daily} /> : null}
      {v2?.instantBookingsUsed !== undefined && (
        <p className="text-sm" data-testid="instant-bookings-used">
          {displayText("New programme · {{used}} of {{total}} instant booking slots used · {{remaining}} remaining", {
            used: v2.instantBookingsUsed, total: v2.instantLimit, remaining: v2.remainingAllowance,
          })}
        </p>
      )}
      <PendingEarningsCard today={summary.today.earnedInr} awaiting={summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout} processing={summary.totalsInr.processing} paid={summary.totalsInr.paid} />
      {summary.historicalCloseout?.pendingInr === 0 && (
        <p className="text-sm" data-testid="historical-earnings-closeout">
          {displayText("Earlier earnings were settled in cash. Historical pending balance ₹{{amount}}", { amount: summary.historicalCloseout.pendingInr })}
        </p>
      )}
      {summary.totalsInr.held > 0 && <div className="space-y-2 border-l-2 border-warning pl-3" data-testid="held-earnings">
        <p className="text-sm font-semibold">{displayText("Held earnings")}: ₹{summary.totalsInr.held}</p>
        <p className="text-xs text-muted-foreground">{displayText("Your held earnings remain unpaid. Check Payment Details and each payout for the reason.")}</p>
        <Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Payment Details")}</Button>
      </div>}
      {summary.readiness && <div className="space-y-2 text-sm">
        <p>{displayText("Current payment method")}: {displayText(bankReady ? "Bank account (Cashfree)" : (hasSavedUpi || v2?.maskedUpiId) ? "UPI ID (RazorpayX)" : summary.readiness.hasBankDetails ? "Bank account (Cashfree) — registration pending" : "No supported payout method")}</p>
        <p>{displayText("Payout eligibility")}: {displayText(bankReady ? "Ready for bank payouts" : "Earnings awaiting payout setup")}</p>
        {!summary.readiness.hasBankDetails && <><p className="text-xs text-muted-foreground">{displayText((hasSavedUpi || v2?.maskedUpiId) ? "Your first instant payouts go to your UPI ID. Add a bank account for daily payouts after that." : "Add your bank account to receive your earnings.")}</p><Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Add bank details")}</Button></>}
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
