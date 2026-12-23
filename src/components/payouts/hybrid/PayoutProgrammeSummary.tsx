/**
 * Instant-payout progress, daily payout schedule and pending earnings — read
 * only from the Admin `get_my_payout_summary()` RPC. Renders nothing on any
 * failure or malformed response; never calculates counts or amounts.
 */
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { useWorkerEarnedTotals } from "@/hooks/useWorkerEarnedTotals";
import { Button } from "@/components/ui/button";
import { createHybridPayoutClient, summaryToDailyView, type HybridPayoutClient } from "@/lib/hybridPayoutApi";
import { canShowPayoutSchedule, readMyPayoutV2Status } from "@/lib/payoutV2Status";
import { payoutPhase, PROVIDER_TEXT } from "@/lib/payoutPhase";
import { DailyPayoutSchedule, PendingEarningsCard, formatSettlementTime } from "./HybridPayoutCards";
import { Progress } from "@/components/ui/progress";
import { QUEUE_HINT } from "@/lib/payoutStatusExplain";
import { PAYOUT_INFO_V1_KEY, readMyPayoutInfoV1, bankStatusText, eligibilityText, hasUpcomingDaily, type UpcomingDaily } from "@/lib/payoutInfoV1";
import { displayLocale } from "@/i18n/display";
import { payoutHoldDisplay } from "@/lib/payoutHoldDisplay";
import { usePayoutOnboardingConfig } from '@/hooks/usePayoutOnboardingConfig';
import { showTemporaryUpiNotice } from '@/lib/upiOnboarding';
import { TemporaryUpiHoldNotice } from '@/components/payouts/TemporaryUpiHoldNotice';

const istTime = (iso: string) => new Date(iso).toLocaleString(displayLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** Upcoming daily payout from get_my_payout_info_v1; nothing due → message, never ₹0. */
function UpcomingDailyCard({ u, scheduleAllowed }: { u: UpcomingDaily | null; scheduleAllowed: boolean }) {
  if (!hasUpcomingDaily(u)) return <div className="rounded-xl border bg-card p-4" data-testid="upcoming-daily"><p className="text-sm text-muted-foreground">{displayText("No upcoming payout")}</p></div>;
  return (
    <div className="space-y-1.5 rounded-xl border bg-card p-4" data-testid="upcoming-daily">
      <div className="flex items-baseline justify-between gap-2"><h3 className="font-semibold">{displayText("Upcoming daily payout")}</h3><span className="text-lg font-bold" data-testid="upcoming-amount">₹{u.amountInr}</span></div>
      <Row k="Bookings included" v={String(u.bookingCount)} />
      {scheduleAllowed && u.eligible && u.scheduledAt && <Row k="Next payout time" v={istTime(u.scheduledAt)} id="upcoming-time" />}
      <p className={`text-xs ${u.eligible ? "text-muted-foreground" : "text-destructive"}`} data-testid="upcoming-eligibility">{displayText(scheduleAllowed && u.eligible ? eligibilityText(u.eligibilityCode) : "Payout timing will appear when bank payouts are available.")}</p>
    </div>
  );
}

const liveClient = createHybridPayoutClient(undefined, true);
const Row = ({ k, v, id }: { k: string; v: string; id?: string }) => <div className="flex justify-between gap-3 text-sm"><span className="basis-2/5 text-muted-foreground">{displayText(k)}</span><span className="min-w-0 flex-1 text-right font-medium break-words" data-testid={id}>{v}</span></div>;

export function PayoutProgrammeSummary({ accountId, client = liveClient }: { accountId: string; client?: HybridPayoutClient }) {
  useWorkerLanguage();
  const navigate = useNavigate();
  const earned = useWorkerEarnedTotals(accountId);
  const earnedPeriods = !earned.isError && earned.data && <div className="space-y-1 text-sm" data-testid="earned-periods" data-ledger-revision={earned.data.ledgerRevision}>
    <p>{displayText("Today's Earnings")}: ₹{earned.data.today}</p>
    <p data-testid="earned-total">{displayText("Total earnings")}: ₹{earned.data.total}</p>
    {earned.data.week != null && <p>{displayText("This week")}: ₹{earned.data.week}</p>}
    <p>{displayText("This month")}: ₹{earned.data.month}</p>
  </div>;
  const onboarding = usePayoutOnboardingConfig(accountId);
  const { data: summary, isError, isPending, refetch } = useQuery({
    queryKey: ["payout-programme-summary", accountId],
    queryFn: () => client.getSummary(),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
    gcTime: 0,
  });
  const { data: info } = useQuery({ queryKey: [PAYOUT_INFO_V1_KEY, accountId], queryFn: () => readMyPayoutInfoV1(), staleTime: 0, refetchOnWindowFocus: true, retry: 1 });
  const holdText = info ? bankStatusText(info.bankStatusCode) : null;
  const { data: v2 } = useQuery({ queryKey: ["payout-v2-status", accountId], queryFn: () => readMyPayoutV2Status(), staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 });
  const scheduleAllowed = canShowPayoutSchedule(v2);
  const payoutHoldText = payoutHoldDisplay(v2?.holdReason).text || holdText;
  if (showTemporaryUpiNotice(onboarding.data, v2)) return <div className="space-y-3" data-testid="payout-programme-summary">
    <TemporaryUpiHoldNotice accountId={accountId} pending={v2?.totals.pending} held={v2?.totals.held} onUpdateBank={() => navigate('/account-details?edit=bank')} />
    {v2 && <p className="text-xs text-muted-foreground">{displayText('Instant payouts completed')}: {v2.successfulInstantCount}/{v2.instantLimit} · {displayText('Being sent')}: {v2.reservedCount} · {displayText('Remaining')}: {v2.remainingAllowance}</p>}
    {summary && <PendingEarningsCard today={earned.isError ? summary.today.earnedInr : earned.data?.today ?? summary.today.earnedInr} awaiting={v2?.totals.pending ?? summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout} processing={v2?.totals.processing ?? summary.totalsInr.processing} paid={v2?.totals.paid ?? summary.totalsInr.paid} />}
    {earnedPeriods}
  </div>;
  if (isError && !v2) return <div role="alert" className="space-y-2">{earnedPeriods}<p className="text-sm text-muted-foreground">{displayText("Couldn't load your payouts. Please try again.")}</p><Button variant="outline" onClick={() => void refetch()}>{displayText("Try again")}</Button></div>;
  if (!summary && !v2) return <>{earnedPeriods}{isPending && <p className="text-sm text-muted-foreground">{displayText("Loading...")}</p>}</>;
  const bankReady = v2?.bankEligible === true;
  const daily = summary ? summaryToDailyView(summary) : null;
  const phase = payoutPhase({
    mode: v2?.payoutMode ?? summary?.payoutMode ?? "held",
    successful: v2?.successfulInstantCount ?? summary?.successfulCount ?? 0,
    limit: v2?.instantLimit ?? summary?.instantSlots.limit ?? 0,
    remaining: v2?.remainingAllowance ?? summary?.remainingCount ?? 0,
    bankReady, provider: v2?.provider,
  });
  const pending = v2?.totals?.pending ?? summary?.pendingEarningsInr ?? summary?.totalsInr.awaiting_payout;
  // Settlement time is the server's (8 PM IST today); never assumed by the app.
  const settleTime = v2?.nextScheduledPayoutAt ? new Date(v2.nextScheduledPayoutAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase() : formatSettlementTime(daily?.settlementTimeIst);
  const settleLine = settleTime ? displayText("Your earnings will be settled daily at {{time}}.", { time: settleTime }) : displayText("Your earnings will be settled daily.");
  return (
    <section className="space-y-3" data-testid="payout-programme-summary">
      {phase.phase === "instant" ? (
        <div className="space-y-2 rounded-xl border bg-card p-4" data-testid="instant-phase-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold">{displayText("Instant payouts")}</h3>
            <span className="text-sm font-medium" data-testid="instant-completed">{displayText("Used: {{used}}/{{total}}", { used: phase.successful, total: phase.limit })} · {displayText("Remaining: {{remaining}}", { remaining: phase.remaining })}</span>
          </div>
          <Progress value={phase.limit ? (phase.successful / phase.limit) * 100 : 0} className="h-1.5" data-testid="instant-progress-bar" />
          {v2?.maskedBankAccount && <Row k="Bank account" v={v2.maskedBankAccount} id="payout-bank" />}
          {v2?.transferMethod && <Row k="Transfer method" v={displayText(v2.transferMethod)} id="payout-transfer-method" />}
          <p className="text-xs text-muted-foreground" data-testid="instant-supporting-text">{!scheduleAllowed ? displayText("Payout timing will appear when bank payouts are available.") : phase.remaining > 0
            ? displayText("Eligible instant payouts are queued after booking completion")
            : settleLine}</p>
          <Row k="Current payment method" v={displayText(v2 ? PROVIDER_TEXT[phase.provider] : "Under review")} id="payout-provider" />
          {pending != null && <Row k="Pending earnings" v={`₹${pending}`} />}
          {scheduleAllowed && v2?.nextExpectedPayout && <Row k="Next expected payout" v={displayText(v2.nextExpectedPayout)} />}
          {payoutHoldText && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText(payoutHoldText)}</p>}
        </div>
      ) : (
        <div className="space-y-2" data-testid="daily-phase-card">
          {phase.phase === "held" && <h3 className="font-semibold">{displayText("On hold")}</h3>}
          {scheduleAllowed && (info ? <UpcomingDailyCard u={info.upcomingDaily} scheduleAllowed={scheduleAllowed} /> : daily && <DailyPayoutSchedule {...daily} transfersActive={scheduleAllowed} nextPayoutAt={v2?.nextScheduledPayoutAt ?? daily.nextPayoutAt} />)}
          <div className="space-y-2 rounded-xl border bg-card p-4">
            {v2?.maskedBankAccount && <Row k="Bank account" v={v2.maskedBankAccount} id="payout-bank" />}
            <Row k="Instant payouts completed" v={`${phase.successful} / ${phase.limit}`} id="instant-completed" />
            {scheduleAllowed && settleTime && <Row k="Next settlement" v={`${settleTime} IST`} id="next-settlement" />}
            {v2?.transferMethod && <Row k="Transfer method" v={displayText(v2.transferMethod)} id="payout-transfer-method" />}
            <Row k="Current payment method" v={displayText(v2 ? PROVIDER_TEXT[phase.provider] : "Under review")} id="payout-provider" />
            {scheduleAllowed && v2?.nextExpectedPayout && <Row k="Next expected payout" v={displayText(v2.nextExpectedPayout)} />}
            {payoutHoldText && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText(payoutHoldText)}</p>}
            <p className="text-xs text-muted-foreground" data-testid="daily-supporting-text">{!scheduleAllowed ? displayText("Payout timing will appear when bank payouts are available.") : settleTime ? displayText("Your eligible earnings are transferred daily at {{time}}. Bank credit time may vary.", { time: settleTime }) : displayText("Your eligible earnings are transferred daily. Bank credit time may vary.")}</p>
          </div>
        </div>
      )}
      {(v2?.reservedCount ?? summary?.reservedCount ?? 0) > 0 && <p role="status" className="text-xs text-muted-foreground" data-testid="payout-queue-hint">{displayText(QUEUE_HINT)}</p>}
      {summary && <PendingEarningsCard today={earned.isError ? summary.today.earnedInr : earned.data?.today ?? summary.today.earnedInr} awaiting={v2?.totals.pending ?? summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout} processing={v2?.totals.processing ?? summary.totalsInr.processing} paid={v2?.totals.paid ?? summary.totalsInr.paid} />}
      {earnedPeriods}
      {v2 && <div className="text-xs text-muted-foreground space-y-1" data-testid="balance-subsets"><p>{displayText("Held earnings")}: ₹{v2.totals.held} · {displayText("Failed transfers")}: ₹{v2.totals.failed}</p><p>{displayText("Held earnings and failed transfers are included in pending earnings. Do not add these amounts together.")}</p></div>}
      {summary?.historicalCloseout?.pendingInr === 0 && (
        <p className="text-sm" data-testid="historical-earnings-closeout">
          {displayText("Earlier earnings were settled in cash. Historical pending balance ₹{{amount}}", { amount: summary.historicalCloseout.pendingInr })}
        </p>
      )}
      {summary && summary.totalsInr.held > 0 && <div className="space-y-2 border-l-2 border-warning pl-3" data-testid="held-earnings">
        <p className="text-sm font-semibold">{displayText("Held earnings")}: ₹{summary.totalsInr.held}</p>
        <p className="text-xs text-muted-foreground">{displayText("Your held earnings remain unpaid. Check Payment Details and each payout for the reason.")}</p>
        <Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Payment Details")}</Button>
      </div>}
      {v2 && phase.provider === "none" && (summary?.totalsInr.held ?? 0) <= 0 && <div className="space-y-2 text-sm">
        <p className="text-xs text-muted-foreground">{displayText("Add a bank account to receive earnings.")}</p>
        <Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Payment Details")}</Button>
      </div>}
      {!v2 && summary?.readiness?.hasBankDetails && !summary.readiness.beneficiaryRegistered && <p className="text-xs text-muted-foreground">{displayText("Your bank details are being registered. Your earnings will be processed once registration is complete.")}</p>}
      {(v2 ? !v2.executionEnabled : summary && !summary.bankPayoutsActive) && (
        <p className="text-xs text-muted-foreground" data-testid="manual-mode-note">
          {displayText("Automatic bank payouts are currently paused. Your earnings remain recorded.")}
        </p>
      )}
    </section>
  );
}
