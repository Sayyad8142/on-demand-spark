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
import { DailyPayoutSchedule, PendingEarningsCard, formatSettlementTime } from "./HybridPayoutCards";
import { Progress } from "@/components/ui/progress";
import { QUEUE_HINT } from "@/lib/payoutStatusExplain";
import { PAYOUT_INFO_V1_KEY, readMyPayoutInfoV1, bankStatusText, eligibilityText, hasUpcomingDaily, type UpcomingDaily } from "@/lib/payoutInfoV1";
import { displayLocale } from "@/i18n/display";

const istTime = (iso: string) => new Date(iso).toLocaleString(displayLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** Upcoming daily payout from get_my_payout_info_v1; nothing due → message, never ₹0. */
function UpcomingDailyCard({ u }: { u: UpcomingDaily | null }) {
  if (!hasUpcomingDaily(u)) return <div className="rounded-xl border bg-card p-4" data-testid="upcoming-daily"><p className="text-sm text-muted-foreground">{displayText("No upcoming payout")}</p></div>;
  return (
    <div className="space-y-1.5 rounded-xl border bg-card p-4" data-testid="upcoming-daily">
      <div className="flex items-baseline justify-between gap-2"><h3 className="font-semibold">{displayText("Upcoming daily payout")}</h3><span className="text-lg font-bold" data-testid="upcoming-amount">₹{u.amountInr}</span></div>
      <Row k="Bookings included" v={String(u.bookingCount)} />
      {u.scheduledAt && <Row k="Next payout time" v={istTime(u.scheduledAt)} id="upcoming-time" />}
      <p className={`text-xs ${u.eligible ? "text-muted-foreground" : "text-destructive"}`} data-testid="upcoming-eligibility">{displayText(eligibilityText(u.eligibilityCode))}</p>
    </div>
  );
}

const liveClient = createHybridPayoutClient(undefined, true);
const Row = ({ k, v, id }: { k: string; v: string; id?: string }) => <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText(k)}</span><span className="text-right font-medium break-all" data-testid={id}>{v}</span></div>;

export function PayoutProgrammeSummary({ accountId, client = liveClient }: { accountId: string; client?: HybridPayoutClient }) {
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
  const { data: info } = useQuery({ queryKey: [PAYOUT_INFO_V1_KEY, accountId], queryFn: () => readMyPayoutInfoV1(), staleTime: 0, refetchOnWindowFocus: true, retry: 1 });
  const holdText = info ? bankStatusText(info.bankStatusCode) : null;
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
    bankReady,
  });
  const pending = summary.pendingEarningsInr ?? summary.totalsInr.awaiting_payout;
  // Settlement time is the server's (8 PM IST today); never assumed by the app.
  const settleTime = formatSettlementTime(daily.settlementTimeIst);
  const settleLine = settleTime ? displayText("Your earnings will be settled daily at {{time}}.", { time: settleTime }) : displayText("Your earnings will be settled daily.");
  return (
    <section className="space-y-3" data-testid="payout-programme-summary">
      {phase.phase === "instant" ? (
        <div className="space-y-2 rounded-xl border bg-card p-4" data-testid="instant-phase-card">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-semibold">{displayText("Instant payouts")}</h3>
            <span className="text-sm font-medium" data-testid="instant-completed">{displayText("Used: {{used}}/{{total}}", { used: phase.successful, total: phase.limit })} · {displayText("Remaining: {{remaining}}", { remaining: phase.remaining })}</span>
          </div>
          <Progress value={phase.limit ? (phase.successful / phase.limit) * 100 : 0} className="h-1.5" data-testid="instant-progress-bar" />
          {v2?.maskedBankAccount && <Row k="Bank account" v={v2.maskedBankAccount} id="payout-bank" />}
          {v2?.transferMethod && <Row k="Transfer method" v={displayText(v2.transferMethod)} id="payout-transfer-method" />}
          <p className="text-xs text-muted-foreground" data-testid="instant-supporting-text">{phase.remaining > 0
            ? displayText("Your first {{total}} eligible payouts are initiated immediately after booking completion. Bank credit time may vary.", { total: phase.limit })
            : settleLine}</p>
          <Row k="Current payment method" v={displayText(PROVIDER_TEXT[phase.provider])} id="payout-provider" />
          <Row k="Pending earnings" v={`₹${pending}`} />
          {!info && v2?.nextExpectedPayout && <Row k="Next expected payout" v={displayText(v2.nextExpectedPayout)} />}
          {(info ? holdText : v2?.holdReason) && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText((info ? holdText : v2?.holdReason) ?? "")}</p>}
        </div>
      ) : (
        <div className="space-y-2" data-testid="daily-phase-card">
          {info ? <UpcomingDailyCard u={info.upcomingDaily} /> : <DailyPayoutSchedule {...daily} />}
          <div className="space-y-2 rounded-xl border bg-card p-4">
            {v2?.maskedBankAccount && <Row k="Bank account" v={v2.maskedBankAccount} id="payout-bank" />}
            <Row k="Instant payouts completed" v={`${phase.successful} / ${phase.limit}`} id="instant-completed" />
            {settleTime && <Row k="Next settlement" v={`${settleTime} IST`} id="next-settlement" />}
            {v2?.transferMethod && <Row k="Transfer method" v={displayText(v2.transferMethod)} id="payout-transfer-method" />}
            <Row k="Current payment method" v={displayText(PROVIDER_TEXT[phase.provider])} id="payout-provider" />
            {v2?.nextExpectedPayout && <Row k="Next expected payout" v={displayText(v2.nextExpectedPayout)} />}
            {(info ? holdText : v2?.holdReason) && <p role="status" className="text-sm text-destructive" data-testid="payout-hold-reason">{displayText((info ? holdText : v2?.holdReason) ?? "")}</p>}
            <p className="text-xs text-muted-foreground" data-testid="daily-supporting-text">{settleLine} {settleTime ? displayText("Your eligible earnings are transferred daily at {{time}}. Bank credit time may vary.", { time: settleTime }) : displayText("Your eligible earnings are transferred daily. Bank credit time may vary.")}</p>
          </div>
        </div>
      )}
      {(v2?.reservedCount ?? summary.reservedCount) > 0 && <p role="status" className="text-xs text-muted-foreground" data-testid="payout-queue-hint">{displayText(QUEUE_HINT)}</p>}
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
      {phase.provider === "none" && summary.totalsInr.held <= 0 && <div className="space-y-2 text-sm">
        <p className="text-xs text-muted-foreground">{displayText("Add a bank account to receive earnings.")}</p>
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
