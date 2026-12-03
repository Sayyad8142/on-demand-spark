import { duringCriticalOperation } from "@/lib/criticalOperations";
/**
 * Admin Payout V2 contract (WORKER_PAYOUT_V2_CONTRACT.md, exported 2026-12-02).
 * Own-worker reads/saves only through the signed-in session; never sends a worker id,
 * never computes modes, totals or schedules. Malformed responses → null (render nothing).
 */
import { supabase } from "@/integrations/supabase/client";

type LooseRpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;
const rpc = (): LooseRpc => supabase.rpc.bind(supabase) as unknown as LooseRpc;

/** Exact server regex after trim + lowercase (§2). */
export const CONTRACT_UPI_RE = /^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9][a-z0-9.-]{1,63}$/;
export const normalizeUpi = (v: string) => v.trim().toLowerCase();

export type PayoutV2Mode = "instant" | "daily" | "held";
export interface PayoutV2Status {
  maskedBankAccount: string | null;
  maskedUpiId: string | null;
  bankEligible: boolean;
  bankVerified: boolean;
  successfulInstantCount: number;
  instantLimit: number;
  remainingAllowance: number;
  payoutMode: PayoutV2Mode;
  nextScheduledPayoutAt: string;
  nextExpectedPayout: string;
  holdReason: string | null;
  cashfreeExecutionEnabled: boolean;
  upiExecutionEnabled: boolean;
  totals: { paid: number; processing: number; held: number; pending: number; failed: number; unpaid: number };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

export function parsePayoutV2Status(raw: unknown): PayoutV2Status | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const t = (o.totals_inr ?? o.totals) as Record<string, unknown> | undefined;
  const mode = o.payout_mode;
  if (mode !== "instant" && mode !== "daily" && mode !== "held") return null;
  const next = str(o.next_scheduled_payout_at ?? o.next_daily_payout_at);
  if (!next || Number.isNaN(Date.parse(next)) || !t || typeof t !== "object") return null;
  const keys = ["paid", "processing", "held", "pending", "failed", "unpaid"] as const;
  const totals = {} as PayoutV2Status["totals"];
  for (const k of keys) { const n = num(t[k]); if (n === null) return null; totals[k] = n; }
  const count = num(o.successful_instant_count), limit = num(o.instant_limit), remaining = num(o.remaining_allowance);
  if (count === null || limit === null || remaining === null) return null;
  return {
    maskedBankAccount: str(o.masked_bank_account), maskedUpiId: str(o.masked_upi_id),
    bankEligible: o.bank_eligible === true, bankVerified: o.bank_verified === true,
    successfulInstantCount: count, instantLimit: limit, remainingAllowance: remaining,
    payoutMode: mode, nextScheduledPayoutAt: next, nextExpectedPayout: str(o.next_expected_payout) ?? "",
    holdReason: str(o.hold_reason ?? o.reason), cashfreeExecutionEnabled: o.cashfree_execution_enabled === true, upiExecutionEnabled: o.upi_execution_enabled === true, totals,
  };
}

export async function readMyPayoutV2Status(call: LooseRpc = rpc()): Promise<PayoutV2Status | null> {
  try {
    const { data, error } = await call("get_my_payout_v2_status", {});
    return error ? null : parsePayoutV2Status(data);
  } catch { return null; }
}

export type SaveUpiResult = { ok: true; status: PayoutV2Status } | { ok: false; error: "invalid_upi" | "unavailable" };

/**
 * UPI-only save (empty string clears). Bank details never go through this unified RPC
 * because it discards bank errors (§2). Success only when the returned status agrees.
 */
async function saveMyUpiInternal(value: string, call: LooseRpc = rpc()): Promise<SaveUpiResult> {
  const upi = normalizeUpi(value);
  if (upi && (upi.length > 255 || !CONTRACT_UPI_RE.test(upi))) return { ok: false, error: "invalid_upi" };
  try {
    const { data, error } = await call("save_my_payout_details", { p_upi_id: upi });
    if (error) return { ok: false, error: `${error.message ?? ""}`.includes("invalid_upi_id") ? "invalid_upi" : "unavailable" };
    const status = parsePayoutV2Status(data);
    if (!status || (upi ? !status.maskedUpiId : status.maskedUpiId)) return { ok: false, error: "unavailable" };
    return { ok: true, status };
  } catch { return { ok: false, error: "unavailable" }; }
}

/** Server payout times — always rendered in Asia/Kolkata regardless of device timezone. */
export function formatIstDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
}

export function saveMyUpi(value: string, call: LooseRpc = rpc()): Promise<SaveUpiResult> {
  return duringCriticalOperation(() => saveMyUpiInternal(value, call));
}
