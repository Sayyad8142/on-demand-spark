/** SERVER-ONLY staged policy. Not imported by the app, not deployed, no provider transport.
 * An approved SDK adapter and atomic database reservation must be connected before enabling.
 */
import { z } from "zod";
export const configurationSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(["openai", "google", "anthropic"]),
  model: z.string().min(1).max(100),
  maxScansPerWorkerPerDay: z.number().int().min(1).max(50),
  monthlyBudgetMicroUsd: z.number().int().min(0).max(1_000_000_000),
  thresholds: z.object({ holder: z.number().min(0).max(100), account: z.number().min(0).max(100), ifsc: z.number().min(0).max(100) }).strict(),
}).strict();
export const DEFAULT_CONFIGURATION = Object.freeze({ enabled: false, provider: "google" as const,
  model: "pending_authenticated_catalog_verification", maxScansPerWorkerPerDay: 5, monthlyBudgetMicroUsd: 0,
  thresholds: { holder: 95, account: 85, ifsc: 85 } });

export interface VerifiedContext { workerId: string; consent: boolean; ownerApproved: boolean }
/** Trusted atomic reservation must include in-flight/unknown requests and whole token cost. */
export interface Reservation { reserve(workerId: string, dailyLimit: number, budget: number): Promise<boolean> }
export async function authorizeFallback(configuration: unknown, context: VerifiedContext | null, reservation: Reservation) {
  const parsed = configurationSchema.safeParse(configuration);
  if (!parsed.success || !parsed.data.enabled || !context?.ownerApproved) return "disabled" as const;
  if (!context.workerId || !context.consent) return "not_authorized" as const;
  if (parsed.data.monthlyBudgetMicroUsd === 0) return "budget_exhausted" as const;
  return await reservation.reserve(context.workerId, parsed.data.maxScansPerWorkerPerDay, parsed.data.monthlyBudgetMicroUsd)
    ? "allowed" as const : "quota_exhausted" as const;
}

/** Only enumerated aggregate counters may be retained; never images, OCR text, IDs or fields. */
export const aggregateSchema = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  provider: z.enum(["local", "openai", "google", "anthropic"]),
  outcome: z.enum(["complete", "review", "failed", "disabled"]),
  durationBucket: z.enum(["under_5s", "5_to_15s", "over_15s"]),
  count: z.number().int().nonnegative(), costMicroUsd: z.number().int().nonnegative(),
}).strict();