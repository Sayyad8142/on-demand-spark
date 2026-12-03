/** Revised UPI-then-bank payout card. Renders only server values; never calculates counts. */
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { displayText } from "@/i18n/display";
import { formatIstTime, upiReminder, upiState, UPI_STATE_TEXT, type UpiProgrammeView } from "@/lib/upiPayoutPolicy";

export interface UpiCardProps {
  upi: UpiProgrammeView; maskedUpiId: string | null; holdReason: string | null;
  bankAdded: boolean; bankReady: boolean; pendingInr: number; nextPayout: string | null; dailyTimeIst: string | null;
}

export function UpiPayoutPolicyCard({ upi, maskedUpiId, holdReason, bankAdded, bankReady, pendingInr, nextPayout, dailyTimeIst }: UpiCardProps) {
  const navigate = useNavigate();
  const reminder = upiReminder(upi, bankReady);
  const time = formatIstTime(dailyTimeIst);
  const state = upiState(maskedUpiId, upi.live);
  const Row = ({ k, v, id }: { k: string; v: string; id?: string }) => <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText(k)}</span><span className="text-right font-medium break-all" data-testid={id}>{v}</span></div>;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" data-testid="upi-payout-policy">
      {reminder === "completed" && <p role="status" className="rounded-lg bg-warning/15 p-3 text-sm font-semibold">{displayText("All your instant UPI payouts are used. Add your bank account to receive daily payouts. Your pending earnings are safe.")}</p>}
      {reminder === "add_bank" && <p role="status" className="rounded-lg bg-muted p-3 text-sm">{displayText("Only a few instant UPI payouts are left. Add your bank account now to keep getting paid.")}</p>}
      <h3 className="font-semibold">{displayText("Instant UPI payouts")}</h3>
      <Row k="UPI ID" v={maskedUpiId ?? displayText("Not added")} />
      <Row k="UPI status" v={displayText(UPI_STATE_TEXT[state])} id="upi-state" />
      <Row k="Used" v={`${upi.used} / ${upi.limit}`} id="upi-used" />
      {upi.reserved > 0 && <Row k="Being sent" v={String(upi.reserved)} />}
      <Row k="Remaining" v={String(upi.remaining)} id="upi-remaining" />
      <Row k="Bank account" v={displayText(bankReady ? "Registered with Cashfree" : bankAdded ? "Registration pending" : "Not added")} />
      <Row k="Pending earnings" v={`₹${pendingInr}`} />
      {nextPayout && <Row k="Next expected payout" v={displayText(nextPayout)} />}
      {holdReason && <p role="status" className="text-sm text-destructive" data-testid="upi-hold-reason">{displayText(holdReason)}</p>}
      {time && <p className="text-xs text-muted-foreground" data-testid="upi-policy-note">{displayText("Your first instant payouts go to your UPI ID. With a bank account, you get one daily payout at")} {time} IST.</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {!bankAdded && <Button onClick={() => navigate("/account-details")}>{displayText("Add Bank Account")}</Button>}
        <Button variant="outline" onClick={() => navigate("/account-details")}>{displayText(maskedUpiId ? "Edit UPI ID" : "Add UPI ID")}</Button>
      </div>
    </section>
  );
}
