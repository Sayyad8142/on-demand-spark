import { displayText, useWorkerLanguage } from "@/i18n/display";
import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useWorkerPayouts } from "@/hooks/useWorkerPayouts";
import { markConfirmedPayout } from "@/lib/hybridPayoutApi";
import { HybridPayoutSection } from "@/components/payouts/hybrid/HybridPayoutSection";
import { HYBRID_PAYOUT_UI_ENABLED } from "@/lib/hybridPayout";
import { PayoutHistorySection } from "@/components/payouts/hybrid/PayoutHistorySection";
import { useWorkerProfile } from "@/hooks/useWorkerProfile";
import { PayoutProgrammeSummary } from "@/components/payouts/hybrid/PayoutProgrammeSummary";
import { EarningsHistorySection } from "@/components/payouts/hybrid/EarningsHistorySection";

// Account-scoped memory ledger survives screen navigation, never stores amounts or changes counters.
const payoutNotices = new Map<string, Set<string>>();

/** Amounts, progress and histories are read only from Admin's own-worker RPCs. */
export default function Earnings() {
  useWorkerLanguage();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { worker } = useWorkerProfile(user?.id);
  const workerId = worker?.id ?? null;
  // Preserve the existing foreground notification infrastructure, never create transfers.
  const ready = useRef(false);
  useEffect(() => { ready.current = false; }, [user?.id]);
  const { loading } = useWorkerPayouts(workerId, row => {
    if (!ready.current || !row?.id || !user) return;
    const seen = payoutNotices.get(user.id) ?? new Set<string>();
    payoutNotices.set(user.id, seen);
    if (!markConfirmedPayout(seen, row.id, row.status ?? "", row.paid_at ?? null)) return;
    toast.success(displayText("₹{{amount}} payout confirmed as paid", { amount: Number(row.payout_amount) || 0 }));
  });
  useEffect(() => { if (!loading && workerId) ready.current = true; }, [loading, workerId]);
  // Opened from a payout notification: bring payout history into view.
  const [params] = useSearchParams();
  const tappedPayout = params.get("payout");
  useEffect(() => { if (tappedPayout && !loading) document.getElementById("payout-history")?.scrollIntoView({ behavior: "smooth" }); }, [tappedPayout, loading]);
  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-10 border-b bg-card">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => navigate(-1)} aria-label={displayText("Back")}><ArrowLeft className="h-5 w-5" /></Button>
          <h1 className="text-xl font-bold">{displayText("Earnings")}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-5 p-4">
        {user ? <>
          <PayoutProgrammeSummary key={`s-${user.id}`} accountId={user.id} hasSavedUpi={!!worker?.upi_id} />
          {HYBRID_PAYOUT_UI_ENABLED && workerId && <HybridPayoutSection />}
          <EarningsHistorySection key={`e-${user.id}`} accountId={user.id} />
          <PayoutHistorySection key={user.id} accountId={user.id} />
        </> : <p className="text-sm text-muted-foreground">{displayText("Please sign in to view your earnings.")}</p>}
      </main>
    </div>
  );
}
