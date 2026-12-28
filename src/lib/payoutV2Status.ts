/**
 * Provider-independent bank payout display; legacy Cashfree replies stay supported.
 * The transfer method shown is the server's own value; the app never picks it.
 * Own-worker reads use the signed-in session; no worker id, payout calculation,
 * transfer execution or client-side eligibility decision is made here.
 */
import {parseCashfreeNeftPolicy,type CashfreeNeftPolicy} from "./cashfreeNeftPolicy";
import { supabase } from "@/integrations/supabase/client";
import { bankProviderFrom, type BankPayoutProvider } from "@/lib/payoutProvider";
import { transferMethodFrom, type TransferMethodLabel } from "@/lib/payoutTransferMethod";

type LooseRpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;
const rpc = (): LooseRpc => supabase.rpc.bind(supabase) as unknown as LooseRpc;

export type PayoutV2Mode = "instant" | "daily" | "held";
export interface PayoutV2Status {
  finalPolicy?: CashfreeNeftPolicy | null;
  maskedBankAccount: string | null;
  bankEligible: boolean;
  bankVerified: boolean;
  successfulInstantCount: number;
  /** Successful + reserved slots, supplied by the server. */
  instantBookingsUsed?: number;
  instantLimit: number;
  /** In-flight Cashfree payouts reserve slots but are not successes. */
  reservedCount: number;
  remainingAllowance: number;
  availableInstantSlots: number;
  instantRail: "cashfree_imps" | "cashfree_neft" | "razorpayx_imps";
  provider: BankPayoutProvider;
  executionEnabled: boolean;
  /** Server-reported bank transfer method (explicit field first, then rail). */
  transferMethod: TransferMethodLabel | null;
  payoutMode: PayoutV2Mode;
  nextScheduledPayoutAt: string;
  nextExpectedPayout: string;
  holdReason: string | null;
  cashfreeExecutionEnabled: boolean;
  totals: { paid: number; processing: number; held: number; pending: number; failed: number; unpaid: number };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const count = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : null);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

export function parsePayoutV2Status(raw: unknown): PayoutV2Status | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if ('payout_policy' in o) {
    if(o.simulated===true || o.sandbox===true)return null;
    const p=parseCashfreeNeftPolicy(o.payout_policy);if(!p)return null;
    const b=p.balances_inr;
    return {finalPolicy:p,maskedBankAccount:p.masked_account_number,bankEligible:p.execution_ready,bankVerified:false,
      successfulInstantCount:0,instantBookingsUsed:p.first_five_completed,instantLimit:5,reservedCount:0,
      remainingAllowance:p.remaining_first_five_opportunities,availableInstantSlots:p.remaining_first_five_opportunities,
      instantRail:'cashfree_neft',provider:'cashfree',executionEnabled:p.active,transferMethod:'NEFT',
      payoutMode:p.next_booking_payout_classification==='immediate'?'instant':p.next_booking_payout_classification==='daily'?'daily':'held',
      nextScheduledPayoutAt:p.next_eligible_payout_cycle??'',nextExpectedPayout:'',holdReason:p.restriction_reason,cashfreeExecutionEnabled:p.active,
      totals:{paid:b.paid,processing:b.processing,held:b.on_hold,pending:b.pending_immediate+b.pending_daily,failed:b.failed_unpaid,unpaid:b.total_unpaid}};
  }
  const t = (o.totals_inr ?? o.totals) as Record<string, unknown> | undefined;
  const mode = o.payout_mode;
  if (mode !== "instant" && mode !== "daily" && mode !== "held") return null;
  // Bank rails only: UPI execution and the separate Smart policy remain unsupported.
  const rail = o.instant_rail;
  if (rail !== "cashfree_imps" && rail !== "cashfree_neft" && rail !== "razorpayx_imps") return null;
  const provider = bankProviderFrom(rail);
  if (!provider || (o.provider != null && bankProviderFrom(o.provider) !== provider)) return null;
  const executionEnabled = "execution_enabled" in o ? o.execution_enabled === true
    : provider === "cashfree" && o.cashfree_execution_enabled === true;
  const next = str(o.next_scheduled_payout_at ?? o.next_daily_payout_at);
  if ((next && Number.isNaN(Date.parse(next))) || !t || typeof t !== "object" || Array.isArray(t)) return null;
  const keys = ["paid", "processing", "held", "pending", "failed", "unpaid"] as const;
  const totals = {} as PayoutV2Status["totals"];
  for (const k of keys) { const n = num(t[k]); if (n === null || n < 0) return null; totals[k] = n; }
  const successful = count(o.successful_instant_count), limit = count(o.instant_limit), remaining = count(o.remaining_allowance);
  const reserved = count(o.reserved_count), available = count(o.available_instant_slots);
  if (successful === null || limit === null || remaining === null || reserved === null || available === null) return null;
  return {
    maskedBankAccount: str(o.masked_bank_account),
    bankEligible: o.bank_eligible === true,
    bankVerified: o.bank_verified === true,
    successfulInstantCount: successful,
    instantBookingsUsed: o.policy === "cashfree_imps_fresh" ? count(o.instant_bookings_used) ?? undefined : undefined,
    instantLimit: limit,
    reservedCount: reserved,
    remainingAllowance: remaining,
    availableInstantSlots: available,
    instantRail: rail,
    provider, executionEnabled,
    transferMethod: transferMethodFrom(o, ["transfer_method", "transfer_mode", "instant_rail"]),
    payoutMode: mode,
    nextScheduledPayoutAt: next ?? "",
    nextExpectedPayout: str(o.next_expected_payout) ?? "",
    holdReason: str(o.hold_reason ?? o.reason),
    cashfreeExecutionEnabled: provider === "cashfree" && executionEnabled,
    totals,
  };
}

export async function readMyPayoutV2Status(call: LooseRpc = rpc()): Promise<PayoutV2Status | null> {
  try {
    const { data, error } = await call("get_my_payout_v2_status", {});
    return error ? null : parsePayoutV2Status(data);
  } catch { return null; }
}

export function formatIstDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
}

/** No schedule promises for disabled, unready, held or unresolved earning holds. */
export function canShowPayoutSchedule(s: PayoutV2Status | null | undefined): boolean {
  return !!s && s.executionEnabled === true && s.bankEligible === true && s.payoutMode !== "held" && !s.holdReason;
}
