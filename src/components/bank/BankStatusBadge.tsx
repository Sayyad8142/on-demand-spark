import { CheckCircle2, Clock3, Landmark, Users, XCircle } from "lucide-react";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { bankAccountState, type BankSetup } from "@/lib/bankSelfService";

/** Only the backend's bank eligibility can show Ready for Payouts. */
export function BankStatusBadge({ setup, eligible = false }: { setup: BankSetup; eligible?: boolean }) {
  useWorkerLanguage();
  const state = bankAccountState(setup, eligible);
  const map = {
    none: { icon: Landmark, label: "Not Added", cls: "bg-muted text-muted-foreground" },
    registering: { icon: Clock3, label: setup === "shared_requested" ? "Verification in progress" : "Registering", cls: "bg-warning/15 text-warning" },
    ready: { icon: CheckCircle2, label: "Registered with Cashfree", cls: "bg-success/15 text-success" },
    correction: { icon: XCircle, label: "Correction Required", cls: "bg-destructive/15 text-destructive" },
    shared: { icon: Users, label: "Shared account verification required", cls: "bg-warning/15 text-warning" },
  }[state];
  const Icon = map.icon;
  return <span data-testid="bank-status-badge" data-setup={setup} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${map.cls}`}><Icon className="h-3.5 w-3.5" />{displayText(map.label)}</span>;
}

export const REVIEW_MESSAGE = "Didi Now is doing a safety check on this bank account. Please call manager if you need help.";
