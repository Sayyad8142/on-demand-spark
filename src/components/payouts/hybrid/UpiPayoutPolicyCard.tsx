/** Revised UPI-then-bank payout card. Renders only server values; never calculates counts. */
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { displayText } from "@/i18n/display";
import { upiReminder, type UpiProgrammeView } from "@/lib/upiPayoutPolicy";

const STATUS = { verified: "Verified", pending: "Verification pending", failed: "Needs correction", not_added: "Not added" } as const;

export function UpiPayoutPolicyCard({ upi, bankAdded, bankReady, pendingInr, nextPayout }: { upi: UpiProgrammeView; bankAdded: boolean; bankReady: boolean; pendingInr: number; nextPayout: string | null }) {
  const navigate = useNavigate();
  const reminder = upiReminder(upi, bankReady);
  const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between gap-3 text-sm"><span className="text-muted-foreground">{displayText(k)}</span><span className="text-right font-medium break-all">{v}</span></div>;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" data-testid="upi-payout-policy">
      {reminder === "completed" && <p role="status" className="rounded-lg bg-warning/15 p-3 text-sm font-semibold">{displayText(upi.limit === 5 ? "Your 5 instant UPI payouts are completed. Add your bank account to continue receiving daily payments. Your pending earnings are safe." : "Your instant UPI payouts are completed. Add your bank account to continue receiving daily payments. Your pending earnings are safe.")}</p>}
      {reminder === "add_bank" && <p role="status" className="rounded-lg bg-muted p-3 text-sm">{displayText("Only a few instant UPI payouts are left. Add your bank account now to keep getting paid.")}</p>}
      <h3 className="font-semibold">{displayText("Instant UPI payouts")}</h3>
      <Row k="UPI ID" v={upi.maskedUpiId ?? displayText("Not added")} />
      <Row k="UPI verification" v={displayText(STATUS[upi.upiStatus])} />
      <Row k="Used" v={`${upi.used} / ${upi.limit}`} />
      <Row k="Remaining" v={String(upi.remaining)} />
      <Row k="Bank account" v={displayText(bankReady ? "Ready for payouts" : bankAdded ? "Registration pending" : "Not added")} />
      <Row k="Pending earnings" v={`₹${pendingInr}`} />
      {nextPayout && <Row k="Next expected payout" v={nextPayout} />}
      {upi.holdReason && <Row k="Payment hold reason" v={upi.holdReason} />}
      <p className="text-xs text-muted-foreground">{displayText("Your first instant payouts go to your UPI ID. After that, add your bank account to receive daily payments.")}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {!bankAdded && <Button onClick={() => navigate("/account-details")}>{displayText("Add Bank Account")}</Button>}
        <Button variant="outline" onClick={() => navigate("/account-details")}>{displayText("Edit UPI ID")}</Button>
      </div>
    </section>
  );
}
