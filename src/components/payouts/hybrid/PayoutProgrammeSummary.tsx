/**
 * Instant-payout progress, daily payout schedule and pending earnings — read
 * only from the Admin `get_my_payout_summary()` RPC. Renders nothing on any
 * failure or malformed response; never calculates counts or amounts.
 */
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { Button } from "@/components/ui/button";
import { createHybridPayoutClient, summaryToDailyView, type HybridPayoutClient } from "@/lib/hybridPayoutApi";
import { readMyPayoutV2Status } from "@/lib/payoutV2Status";
import { payoutPhase, PROVIDER_TEXT } from "@/lib/payoutPhase";
import { DailyPayoutSchedule, PendingEarningsCard } from "./HybridPayoutCards";

const liveClient = createHybridPayoutClient(undefined, true);
const Row = ({ k, v, id }: { k: string; v: string; id?: string }) => <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText(k)}</span><span className="text-right font-medium break-all" data-testid={id}>{v}</span></div>;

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
  const phase = payoutPhase({
    mode: v2?.payoutMode ?? summary.payoutMode,
    successful: v2?.successfulInstantCount ?? summary.successfulCount,
    limit: v2?.instantLimit ?? summary.instantSlots.limit,
    remaining: v2?.remainingAllowance ?? summary.remainingCount,
    bankReady, hasUpi: hasSavedUpi || !!v2?.maskedUpiId,
  });
  const pending = summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout;
  return (
    <section className="space-y-3" data-testid="payout-programme-summary">
      {phase.phase === "instant" ? (
        <div className="space-y-2 rounded-xl border bg-card p-4" data-testid="instant-phase-card">
          <h3 className="font-semibold">{displayText("Instant payouts")}</h3>
          <Row k="Instant payouts completed" v={`${phase.successful} / ${phase.limit}`} id="instant-completed" />
          <Row k="Remaining" v={String(phase.remaining)} id="instant-remaining" />
          <Row k="Current payment method" v={displayText(PROVIDER_TEXT[phase.provider])} id="payout-provider" />
          <Row k="Pending earnings" v={`₹${pending}`} />
          {v2?.nextExpectedPayout && <Row k="Next expected payout" v={displayText(v2.nextExpectedPayout)} />}
          {v2?.holdReason && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText(v2.holdReason)}</p>}
        </div>
      ) : (
        <div className="space-y-2" data-testid="daily-phase-card">
          <DailyPayoutSchedule {...daily} />
          <div className="space-y-2 rounded-xl border bg-card p-4">
            <Row k="Instant payouts completed" v={`${phase.successful} / ${phase.limit}`} id="instant-completed" />
            <Row k="Current payment method" v={displayText(PROVIDER_TEXT[phase.provider])} id="payout-provider" />
            {v2?.nextExpectedPayout && <Row k="Next expected payout" v={displayText(v2.nextExpectedPayout)} />}
            {v2?.holdReason && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText(v2.holdReason)}</p>}
          </div>
        </div>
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
      {phase.provider === "none" && <div className="space-y-2 text-sm">
        <p className="text-xs text-muted-foreground">{displayText("Add a UPI ID or bank account to receive your earnings.")}</p>
        <Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Payment Details")}</Button>
      </div>}
      {summary.readiness?.hasBankDetails && !summary.readiness.beneficiaryRegistered && <p className="text-xs text-muted-foreground">{displayText("Your bank details are being registered. Your earnings will be processed once registration is complete.")}</p>}
      {!summary.bankPayoutsActive && (
        <p className="text-xs text-muted-foreground" data-testid="manual-mode-note">
          {displayText("Automatic bank payouts are currently paused. Your earnings remain recorded.")}
        </p>
      )}
    </section>
  );
}
