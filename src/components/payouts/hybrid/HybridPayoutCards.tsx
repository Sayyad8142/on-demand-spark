/**
 * Hybrid payout UI building blocks. They render only the server values given
 * (PayoutProgrammeSummary feeds them from get_my_payout_summary).
 */
import { payoutProviderText } from "@/lib/payoutProvider";
import { useState } from "react";
import { Link } from "react-router-dom";
import { isBankCorrectionRequired } from "@/lib/bankSelfService";
import { ChevronDown, Zap, CalendarClock, Clock, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { displayText, displayLocale, useWorkerLanguage } from "@/i18n/display";
import { contractStatusState } from "@/lib/hybridPayoutApi";
import { PayoutStatusBadge } from "@/components/payouts/PayoutStatusBadge";
import { workerPayoutStatus, PAYOUT_STATUS_TEXT, type WorkerPayoutStatus } from "@/lib/payoutStatusExplain";
import { statusFromCode, reasonCodeHint, CODE_STATE } from "@/lib/payoutInfoV1";

import {
  normalizeInstantProgress, instantSlotsExhausted, consolidatedMatches,
  type InstantProgressView, type DailyScheduleView, type ConsolidatedPayoutView, type ManualPayoutView,
} from "@/lib/hybridPayout";

const istTime = (iso: string) =>
  new Date(iso).toLocaleString(displayLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function InstantPayoutProgress(props: InstantProgressView) {
  useWorkerLanguage();
  const v = normalizeInstantProgress(props);
  if (instantSlotsExhausted(v)) return null; // Daily schedule card takes over.
  return (
    <Card data-testid="instant-progress">
      <CardContent className="p-4 space-y-2">
        <div className="flex items-center gap-2 font-semibold"><Zap className="h-4 w-4 text-primary" />{displayText("Instant payouts")}</div>
        <Progress value={v.slotsTotal ? (v.slotsSettled / v.slotsTotal) * 100 : 0} />
        <p className="text-sm">{displayText("{{used}} of {{total}} instant payouts completed", { used: v.slotsSettled, total: v.slotsTotal })}</p>
        {v.slotsRemaining !== undefined && <p className="text-xs text-muted-foreground">{displayText("{{remaining}} instant payouts remaining", { remaining: v.slotsRemaining })}</p>}
        {!!v.slotsReserved && <p className="text-xs text-muted-foreground" data-testid="instant-reserved">{displayText("{{reserved}} instant payout processing", { reserved: v.slotsReserved })}</p>}
        <p className="text-xs leading-relaxed text-muted-foreground">{displayText("Your first {{total}} eligible booking payouts are transferred individually after booking completion.", { total: v.slotsTotal })} {formatSettlementTime(props.settlementTimeIst) ? displayText("After that, your eligible earnings are scheduled together every day at {{time}} IST.", { time: formatSettlementTime(props.settlementTimeIst) ?? "" }) : displayText("After that, your eligible earnings are scheduled together every day.")}</p>
      </CardContent>
    </Card>
  );
}

/** "20:00:00" → "8:00 PM" (display only, from the server value). */
export function formatSettlementTime(timeIst: string | null | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(timeIst ?? "");
  if (!m) return null;
  const h = Number(m[1]); if (h > 23 || Number(m[2]) > 59) return null;
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

export function DailyPayoutSchedule({ nextPayoutAt, transfersActive, settlementAmount, settlementTimeIst, settlementEstimated }: DailyScheduleView) {
  useWorkerLanguage();
  return (
    <Card data-testid="daily-schedule">
      <CardContent className="p-4 space-y-1">
        <div className="flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4 text-primary" />{displayText("Daily payouts")}{transfersActive && formatSettlementTime(settlementTimeIst) ? ` · ${formatSettlementTime(settlementTimeIst)} IST` : ""}</div>
        {transfersActive && nextPayoutAt && <p className="text-sm">{displayText("Next payout:")} {istTime(nextPayoutAt)}</p>}
        {settlementAmount !== undefined && <p className="text-sm">{displayText(settlementEstimated === false ? "Upcoming settlement" : "Estimated next payout")}: ₹{settlementAmount}</p>}
        <p className="text-xs leading-relaxed text-muted-foreground">{displayText("Your eligible earnings will be transferred together in one payment.")}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{displayText("Transfer starts at this time; bank credit time may vary.")}</p>
        {!transfersActive && (
          <p className="text-xs text-muted-foreground">{displayText("Bank transfers are paused. Didi Now will pay you; status shows Paid only after it is confirmed.")}</p>
        )}
      </CardContent>
    </Card>
  );
}

export function PendingEarningsCard({ today, awaiting, processing, paid }: { today: number; awaiting: number; processing: number; paid: number }) {
  useWorkerLanguage();
  const cells: [string, number][] = [["Today's Earnings", today], ["Pending earnings", awaiting], ["Processing", processing], ["Paid", paid]];
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="pending-earnings">
      {cells.map(([label, amt]) => (
        <Card key={label} className="p-3 text-center">
          <p className="text-lg font-bold">₹{amt}</p>
          <p className="text-[11px] text-muted-foreground">{displayText(label)}</p>
        </Card>
      ))}
    </div>
  );
}

export function ConsolidatedPayoutItem({ payout, onOpen, detailLoading, detailError, onRetry, scheduleAllowed = false }: { scheduleAllowed?: boolean; payout: ConsolidatedPayoutView; onOpen?: () => void; detailLoading?: boolean; detailError?: boolean; onRetry?: () => void }) {
  useWorkerLanguage();
  const [open, setOpen] = useState(false);
  const coded = payout.statusCode ? statusFromCode(payout.statusCode, payout.paidAt) : null;
  const historyLabel = coded ? PAYOUT_STATUS_TEXT[coded].label
    : payout.historicalDisposition === "cash_settled" ? "Settled in cash"
    : payout.historicalDisposition === "transfer_review" ? "Historical transfer under review"
    : PAYOUT_STATUS_TEXT[workerPayoutStatus(payout.status, payout.paidAt, payout.failureReason)].label;
  const statusHint = coded ? (reasonCodeHint(payout.statusCode ?? "", payout.reasonCode ?? null) ?? PAYOUT_STATUS_TEXT[coded].hint)
    : payout.historicalDisposition ? null : PAYOUT_STATUS_TEXT[workerPayoutStatus(payout.status, payout.paidAt, payout.failureReason)].hint;
  const state = coded ? CODE_STATE[coded] : payout.historicalDisposition === "cash_settled" ? "earned"
    : payout.historicalDisposition === "transfer_review" ? "on_hold" : contractStatusState(payout.status, payout.paidAt);
  const needsBankFix = coded ? coded === "bank_required" && !payout.historical : !payout.historicalDisposition && isBankCorrectionRequired(payout.failureReason);
  const count = payout.bookingCount ?? payout.bookings.length;
  return (
    <Card>
      <CardContent className="p-3 space-y-2">
        <Button type="button" variant="ghost" className="h-auto whitespace-normal p-0 flex w-full items-center justify-between gap-2" onClick={() => { if (!open) onOpen?.(); setOpen((o) => !o); }} aria-expanded={open}>
          <span className="text-left">
            <span className="block text-lg font-bold">₹{payout.amount}</span>
            <span className="text-xs text-muted-foreground">
              {displayText(payout.kind === "daily" ? "Daily payout" : payout.kind === "legacy" ? "Legacy payout" : payout.kind === "manual" ? "Paid by Didi Now team" : "Instant payout")} · {displayText("{{count}} bookings", { count })}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1"><PayoutStatusBadge state={state} label={historyLabel} /><ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} /></span>
        </Button>
        {statusHint && <p className="text-xs text-muted-foreground" data-testid="payout-status-hint">{displayText(statusHint)}</p>}
        {(payout.paidAt || payout.createdAt) && <p className="text-xs text-muted-foreground">{payout.paidAt ? `${displayText("Payment date")}: ` : ""}{istTime(payout.paidAt || payout.createdAt || "")}</p>}
        {payoutProviderText(payout.provider) && <p className="text-xs text-muted-foreground" data-testid="payout-provider-history">{displayText("Payment provider")}: {payoutProviderText(payout.provider)}</p>}
        {payout.transferMethod && <p className="text-xs text-muted-foreground" data-testid="payout-transfer-method">{displayText(payout.transferMethodRequested ? "Requested transfer method" : "Transfer method")}: {displayText(payout.transferMethod)}</p>}
        {state === "paid" && payout.bankReference && <p className="break-all text-xs text-muted-foreground">{displayText("UTR")}: {payout.bankReference}</p>}
        {payout.reference && payout.reference !== payout.bankReference && <p className="break-all text-xs text-muted-foreground">{displayText("Reference No.")} {payout.reference}</p>}
        {scheduleAllowed && payout.nextRetryAt && coded === "retry_scheduled" && <p className="text-xs text-muted-foreground" data-testid="payout-next-retry">{displayText("Next retry")}: {istTime(payout.nextRetryAt)}</p>}
        {scheduleAllowed && payout.scheduledAt && coded === "scheduled" && <p className="text-xs text-muted-foreground">{displayText("Scheduled for")}: {istTime(payout.scheduledAt)}</p>}
        {payout.statusCode && <p className="text-xs text-muted-foreground" data-testid="payout-destination">{displayText("Sent to")}: {payout.destinationRecorded && payout.destination ? [payout.destination.bankName, payout.destination.maskedAccount].filter(Boolean).join(" ") || displayText("Not recorded") : displayText("Not recorded")}</p>}
        {!coded && (state === "failed" || state === "reversed" || state === "on_hold") && payout.failureReason && <p className="text-xs text-destructive">{displayText("Didi Now is checking this payout.")}</p>}
        {needsBankFix && <Button asChild variant="outline" className="w-full min-h-11 h-auto whitespace-normal py-2"><Link to="/account-details?edit=bank">{displayText("Fix bank details")}</Link></Button>}
        {payout.bookings.length > 0 && !consolidatedMatches(payout) && <p className="text-xs text-warning">{displayText("Amounts are being checked by Didi Now")}</p>}
        {open && (
          <ul className="space-y-1 border-t pt-2 text-xs">
            {detailLoading && <li>{displayText("Loading...")}</li>}
            {detailError && <li><Button variant="outline" size="sm" onClick={onRetry}>{displayText("Retry")}</Button></li>}
            {payout.bookings.map((b) => (
              <li key={b.bookingId} className="flex justify-between gap-2" data-testid="breakdown-booking"><span className="min-w-0"><span className="font-mono">#{b.bookingId.slice(0, 8)}</span>{b.completedAt && <span className="block text-muted-foreground">{istTime(b.completedAt)}</span>}</span><span className="shrink-0">₹{b.amount}</span></li>
            ))}
            {payout.bookings.length > 0 && <li className="flex justify-between border-t pt-1 font-semibold" data-testid="breakdown-total"><span>{displayText("Total payout")}</span><span>₹{payout.amount}</span></li>}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ManualPayoutConfirmation({ amount, paidAt, reference, verified }: ManualPayoutView) {
  useWorkerLanguage();
  return (
    <Card data-testid="manual-payout">
      <CardContent className="p-3 space-y-1">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {verified ? <ShieldCheck className="h-4 w-4 text-success" /> : <Clock className="h-4 w-4 text-warning" />}
          {verified ? displayText("Paid by Didi Now team") : displayText("Manual payment being verified")}
        </div>
        <p className="text-lg font-bold">₹{amount}</p>
        <p className="text-xs text-muted-foreground">{istTime(paidAt)}</p>
        {verified && reference && <p className="text-xs text-muted-foreground">{displayText("Reference No.")} {reference}</p>}
      </CardContent>
    </Card>
  );
}
