/**
 * Display-only worker payout status: maps the server status (and server
 * failure/hold reason) to one of eight labels with a short explanation.
 * Never decides eligibility or triggers anything; Paid needs server paid_at.
 */
import { contractStatusState } from "@/lib/hybridPayoutApi";
import { isBankCorrectionRequired } from "@/lib/bankSelfService";

export type WorkerPayoutStatus =
  | "awaiting" | "processing" | "waiting_previous" | "scheduled" | "paid"
  | "bank_required" | "registration_pending" | "under_review" | "failed"
  | "reversed" | "retry_scheduled" | "retrying" | "on_hold" | "admin_action" | "paid_cash";

export const PAYOUT_STATUS_TEXT: Record<WorkerPayoutStatus, { label: string; hint: string }> = {
  awaiting: { label: "Awaiting payout", hint: "Your earning is recorded and waiting to be sent." },
  processing: { label: "Processing", hint: "Bank transfer started. Waiting for bank confirmation. Bank credit time may vary." },
  waiting_previous: { label: "Waiting for previous transfer", hint: "A previous transfer is processing. This payout starts automatically after it." },
  scheduled: { label: "Scheduled for daily payout", hint: "Included in a daily payout. Check the current payout status for timing." },
  paid: { label: "Paid successfully", hint: "Bank confirmed this transfer." },
  bank_required: { label: "Bank details required", hint: "Add or fix your bank account to receive this." },
  registration_pending: { label: "Bank registration required", hint: "Your bank account is being registered. Payout starts after that." },
  under_review: { label: "Under review", hint: "Didi Now is checking this payout." },
  reversed: { label: "Reversed", hint: "This transfer was reversed. Check each earning for its current status." },
  failed: { label: "Transfer failed", hint: "The bank did not accept this transfer." },
  retry_scheduled: { label: "Retry scheduled", hint: "Didi Now has scheduled another attempt. Bank credit time may vary." },
  retrying: { label: "Retrying", hint: "Didi Now is sending this transfer again. Waiting for bank confirmation." },
  on_hold: { label: "On hold", hint: "This payout is paused. Your earnings are safe." },
  admin_action: { label: "Admin action required", hint: "Didi Now needs to check this payout. We will contact you if needed." },
  paid_cash: { label: "Paid in cash", hint: "This amount was paid to you in cash." },
};

const REG_PENDING = /registration|beneficiary|pending verification/i;
const BANK_MISSING = /no bank|bank (account )?required|add (a )?bank|missing bank/i;

export function workerPayoutStatus(status: string, paidAt: string | null, reason?: string | null): WorkerPayoutStatus {
  if (status === "retry_scheduled") return "retry_scheduled";
  if (status === "retrying") return "retrying";
  const state = contractStatusState(status, paidAt);
  if (state === "paid") return "paid";
  if (state === "processing") return "processing";
  if (state === "reversed") return "reversed";
  if (state === "failed") return isBankCorrectionRequired(reason) ? "bank_required" : "failed";
  if (state === "on_hold") {
    if (reason && (isBankCorrectionRequired(reason) || BANK_MISSING.test(reason))) return "bank_required";
    if (reason && REG_PENDING.test(reason)) return "registration_pending";
    return "under_review";
  }
  return ["prepared", "scheduled"].includes(status) ? "scheduled" : "awaiting";
}

export const QUEUE_HINT = "A previous transfer is processing. Your next eligible payout will start automatically once it is resolved.";
