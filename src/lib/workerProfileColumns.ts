import type { Database } from "@/integrations/supabase/types";

type WorkerRow = Database["public"]["Tables"]["workers"]["Row"];

/**
 * Columns the shared worker profile (Home, Profile, Settings, Reviews, app shell)
 * may load. Never add FCM tokens, bank details or payout-provider fields here.
 */
export const WORKER_PROFILE_FIELDS = [
  "id", "user_id", "full_name", "phone", "photo_url",
  "community", "communities", "selected_community_id", "service_types",
  "is_active", "is_available", "is_busy", "is_blocked", "blocked_reason",
  "approval_status", "availability_requires_approval",
  "fcm_token_status", "payout_ready", "rating", "total_ratings", "updated_at",
] as const satisfies readonly (keyof WorkerRow)[];

export const WORKER_PROFILE_COLUMNS = WORKER_PROFILE_FIELDS.join(", ");
export type WorkerProfile = Pick<WorkerRow, (typeof WORKER_PROFILE_FIELDS)[number]>;

/** Bank fields — only the payout details screen may load these. */
export const WORKER_PAYOUT_DETAIL_FIELDS = [
  "id", "account_holder_name", "bank_account_number",
  "ifsc_code", "bank_name", "passbook_url",
] as const satisfies readonly (keyof WorkerRow)[];
export const WORKER_PAYOUT_DETAIL_COLUMNS = WORKER_PAYOUT_DETAIL_FIELDS.join(", ");
export type WorkerPayoutDetails = Pick<WorkerRow, (typeof WORKER_PAYOUT_DETAIL_FIELDS)[number]>;

/**
 * Fields the client must never write: account linkage, approval/blocking, payout readiness,
 * bank verification, ratings, scores/tiers and deletion. Mirrors the staged DB guard in
 * docs/worker-profile-guard-2026-12-09/ (the server is the real authority).
 */
export const SERVER_OWNED_WORKER_FIELDS = [
  "id", "user_id", "phone",
  "approval_status", "approval_rejection_reason", "approval_reviewed_at", "approval_reviewed_by",
  "availability_requires_approval", "is_active",
  "is_blocked", "blocked_at", "blocked_by", "blocked_reason", "blocked_until",
  "payout_ready", "payout_verified_at", "payout_last_error", "bank_details_verified",
  "bank_verification_status", "bank_verification_notes", "bank_verified_at",
  "razorpay_contact_id", "razorpay_bank_fund_account_id", "razorpay_vpa_fund_account_id", "razorpay_fund_account_id",
  "cashfree_beneficiary_id", "cashfree_beneficiary_status", "cashfree_review_flagged_at",
  "cashfree_review_reason", "cashfree_review_related_worker_id",
  "cashfree_shared_bank_approved_at", "cashfree_shared_bank_approved_by",
  "rating", "total_ratings", "admin_override_rating", "rating_bucket",
  "priority_score", "priority_score_updated_at", "score_reason", "reliability_score",
  "reachability_score", "reachability_status", "acceptance_rate_7d", "admin_fault_7d",
  "not_reached_7d", "total_requests_7d", "is_core_worker",
  "total_bookings_completed", "total_earnings", "first_booking_completed_at", "last_booking_completed_at",
  "dispatch_cooldown_until", "push_deprioritized_until", "push_block_reason", "respect_availability",
  "reconnect_paused_by_admin", "deleted_at", "deleted_by", "deletion_reason", "pending_permanent_delete_at",
] as const;

/** Drops server-owned fields from any profile update payload. */
export function sanitizeWorkerUpdate<T extends Record<string, unknown>>(updates: T): Omit<T, "id" | "user_id"> {
  const out: Record<string, unknown> = { ...updates };
  for (const f of SERVER_OWNED_WORKER_FIELDS) delete out[f];
  return out as Omit<T, "id" | "user_id">;
}
