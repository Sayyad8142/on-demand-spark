import { z } from "zod";

export const CASHFREE_LIFETIME_POLICY = "cashfree_neft_first5_daily_v1";
const amount = z.number().finite().nonnegative();
const timestamp = z.string().datetime({ offset: true });
export const lifetimeBalancesSchema = z.object({
  on_hold: amount, pending_immediate: amount, pending_daily: amount,
  processing: amount, failed_unpaid: amount, restricted: amount,
  paid: amount, total_unpaid: amount,
}).superRefine((v, ctx) => {
  const parts = v.on_hold + v.pending_immediate + v.pending_daily + v.processing + v.failed_unpaid + v.restricted;
  if (Math.abs(parts - v.total_unpaid) > 0.005) ctx.addIssue({ code: "custom", message: "Non-overlapping unpaid categories do not match total" });
});
const policySchema = z.object({
  identifier: z.literal(CASHFREE_LIFETIME_POLICY), version: z.literal(1),
  activated_at: timestamp.nullable(), issuance_enabled: z.boolean(),
  provider: z.literal("cashfree"), transfer_method: z.literal("neft"),
  immediate_booking_limit: z.literal(5), daily_time_ist: z.literal("20:00:00"),
  bank_optional: z.literal(true), razorpayx_enabled: z.literal(false),
  upi_enabled: z.literal(false), penny_drop_enabled: z.literal(false),
  reverse_penny_drop_enabled: z.literal(false), fallback_enabled: z.literal(false),
}).superRefine((p, ctx) => {
  if (p.issuance_enabled && !p.activated_at) ctx.addIssue({ code: "custom", message: "Activation evidence missing" });
});
const workerSchema = z.object({
  worker_id: z.string().uuid(), worker_name: z.string().nullable(), registration_completed_at: timestamp.nullable(),
  cohort: z.enum(["new", "grandfathered"]), policy_version: z.number().int().positive(),
  lifetime_completed_count: z.number().int().nonnegative(),
  first_five_completed: z.number().int().min(0).max(5).nullable(),
  remaining_first_five: z.number().int().min(0).max(5).nullable(),
  current_classification: z.enum(["immediate", "daily", "held", "grandfathered"]).nullable(),
  next_booking_classification: z.enum(["immediate", "daily", "grandfathered"]),
  bank_status: z.enum(["not_added", "submitted_unverified", "invalid", "restricted"]),
  masked_account_number: z.string().regex(/^(?:X|\*|•){4,}\d{4}$/).nullable(),
  execution_ready: z.boolean(), restriction_reason: z.string().nullable(),
  balances: lifetimeBalancesSchema, next_cycle_at: timestamp.nullable(),
  last_confirmed_payout_at: timestamp.nullable(), provider_reference: z.string().nullable(), utr: z.string().nullable(),
}).superRefine((w, ctx) => {
  if (w.cohort === "grandfathered" && (w.first_five_completed !== null || w.remaining_first_five !== null || w.next_booking_classification !== "grandfathered"))
    ctx.addIssue({ code: "custom", message: "Grandfathered workers cannot be granted a fresh allowance" });
  if (w.cohort === "new" && (w.first_five_completed !== Math.min(5, w.lifetime_completed_count) || w.remaining_first_five !== Math.max(0, 5 - w.lifetime_completed_count)))
    ctx.addIssue({ code: "custom", message: "Inconsistent server progression" });
  if (w.cohort === "new" && w.next_booking_classification !== (w.lifetime_completed_count < 5 ? "immediate" : "daily"))
    ctx.addIssue({ code: "custom", message: "Inconsistent next-booking classification" });
  if (w.execution_ready && (w.bank_status === "not_added" || w.bank_status === "invalid" || w.bank_status === "restricted"))
    ctx.addIssue({ code: "custom", message: "Bank execution state is inconsistent" });
});
export const cashfreeLifetimeOverviewSchema = z.object({
  contract_version: z.literal(1), generated_at: timestamp, policy: policySchema,
  balances: lifetimeBalancesSchema,
  historical: z.object({ owner_settled_protected: amount, reconciliation_required: amount }),
  cohorts: z.object({ new: z.number().int().nonnegative(), grandfathered: z.number().int().nonnegative(), without_bank: z.number().int().nonnegative(), submitted_bank: z.number().int().nonnegative(), first_five: z.number().int().nonnegative(), daily: z.number().int().nonnegative() }),
  next_cycle_at: timestamp.nullable(), cashfree_balance: z.object({ available_inr: amount, refreshed_at: timestamp }).nullable(),
  workers: z.array(workerSchema), worker_count: z.number().int().nonnegative(), offset: z.number().int().nonnegative(), limit: z.number().int().min(1).max(100),
});
export type CashfreeLifetimeOverview = z.infer<typeof cashfreeLifetimeOverviewSchema>;
/** Only validates server facts; never allocates progression or computes execution eligibility in a client. */
export function parseCashfreeLifetimeOverview(input: unknown): CashfreeLifetimeOverview | null {
  const parsed = cashfreeLifetimeOverviewSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}