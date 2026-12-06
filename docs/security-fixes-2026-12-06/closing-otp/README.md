# DIDI-NOW-CLOSING-OTP-SECURITY-0612 — Closing OTP (WM-LIVE-01, WM-LIVE-08, attempt protection)

**Status: staged, NOT applied.** Nothing was executed on the shared database, no function was deployed, no booking/OTP/payout touched.

## Live state (read-only, 2026-12-06)
- `authenticated` and `anon` have SELECT on `bookings.completion_otp`; RLS lets the assigned worker read their booking row → worker can read the customer Closing OTP (WM-LIVE-08).
- `bookings_worker_update_assigned` / `bookings_update_own_firebase` allow updates; `guard_booking_completion_source` only checks labels and `guard_booking_sensitive_fields` does not protect `status`, `completion_source`, `completed_by`, `otp_verified_at`, `completed_at` → a worker (or customer) can write `status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now()` and fire both payout triggers (WM-LIVE-01).
- Duplicate earnings are already prevented by `worker_payouts_booking_id_unique`; the payout triggers fire only on the transition into `completed`.
- Worker App source never reads `completion_otp`, never uses `select("*")` on bookings, and completes only via `complete-booking-with-otp` (service role, verifies login, assignment, OTP, state) or `otp-v2-gateway`.

## Files (apply in this order, each in its own transaction)
1. `001_completion_lock.sql` — trigger `aaa1_guard_booking_completion_lock`: only service_role, direct DB sessions or `is_admin()` may move a booking into `completed`, change completion evidence/`completion_otp`, or re-open a completed booking. Admin (non-service) completions are logged to `booking_events` (`admin_completion`). Revokes `update_booking_status` from app logins. Rollback: `001_completion_lock_ROLLBACK.sql`.
2. `002_completion_otp_column_lock.sql` — replaces table-wide SELECT for `anon`/`authenticated` with SELECT on every column except `completion_otp`; adds `admin_get_booking_completion_otp(uuid)` (admin-only). Customer rating-to-reveal (`submit_worker_rating_verified`, SECURITY DEFINER) is unchanged. Rollback: `002_completion_otp_column_lock_ROLLBACK.sql`.

3. `003_closing_otp_attempt_protection.sql` — tables `closing_otp_attempts` (per-booking counter/lock, no OTP stored) and `closing_otp_attempt_log` (audit, admin-readable only); service-role-only `_closing_otp_verify_and_complete(booking, worker, otp)` which locks the booking row, refuses non-assigned workers and non-completable/cancelled bookings, enforces ≥3 s between attempts and 5 wrong → 15-minute lock, and on a correct code completes the booking in the same transaction (replay returns `already_completed`); admin-only `admin_reset_closing_otp_attempts(booking, reason)` (reason ≥5 chars, audited). Rollback: `003_closing_otp_attempt_protection_ROLLBACK.sql`.
4. `edge-function/complete-booking-with-otp.index.ts` — staged replacement for the hosted `complete-booking-with-otp`: verifies the login and assignment as before, then calls `_closing_otp_verify_and_complete` instead of comparing the code itself; returns `code` (`OTP_INCORRECT`, `OTP_LOCKED`, `OTP_TOO_FAST`, `NOT_ASSIGNED`, `BOOKING_NOT_COMPLETABLE`), `attempts_remaining`, `retry_after_seconds`. Payout creation, history and event logging are unchanged. **Deploy only after 003 is applied** (otherwise every legacy completion fails with 503). Rollback: redeploy the current `supabase/functions/complete-booking-with-otp/index.ts`.

Apply order: 001 → 003 → deploy staged edge function → (after User App/Admin requirements) 002.
The Worker App (this commit) already shows the new messages in English, Hindi and Telugu and falls back to the existing handling when the server sends no `code`, so it is safe before and after the server change.
The hosted `otp-v2-gateway` (Admin-owned) has its own lock codes (`LOCKED`, `LIFETIME_LOCKED`) and is not changed; Admin should confirm it enforces equivalent limits for V2 bookings. Start OTP (`verify_start_otp`) is not touched.

001 is safe to apply independently. **002 is blocked** until User App and Admin Panel meet the requirements below.

## User App compatibility requirements (before 002)
- No `bookings` read as anon/authenticated may include `completion_otp` or use `select("*")` / `select()` / realtime payload reads of `completion_otp`. Use explicit column lists.
- Closing OTP reveal must come only from `submit_worker_rating_verified` (rating-to-reveal).
- No User App code may write `status='completed'`, `completion_source`, `completed_by`, `otp_verified_at`, `completed_at` or `completion_otp` (blocked by 001).
- Payment-safety migrations: must not replace `guard_booking_sensitive_fields`, `guard_booking_completion_source`, `create_worker_payout_on_completion` or the payout triggers in a way that removes these checks; if they recreate the bookings table grants, they must re-apply 002's column grant (and grant SELECT on any newly added bookings column explicitly). Apply payment-safety migrations and 001/002 in one coordinated window, 001 first.

## Admin Panel verification prompt
Perform a **read-only** verification for WORKER-SECURITY-OTP-0612. Do not migrate, deploy or change data.
1. Search the Admin Panel source for every read of `bookings.completion_otp` and every `from("bookings").select("*")` / unlisted select made with a user (non-service-role) session. List each file and line. Each must move to `admin_get_booking_completion_otp(booking_id)` or an explicit column list before 002.
2. List every Admin path that completes a booking (`admin_complete_booking_with_otp`, `admin_set_booking_status`, direct updates, cron/SQL jobs, edge functions). Confirm each runs as service_role, as postgres, or as a user for whom `is_admin()` is true. Any other path will be refused by 001.
3. Confirm the hosted `complete-booking-with-otp` and `otp-v2-gateway` functions use the service role for the final booking update and verify the login, assignment, OTP and booking state first.
4. Confirm the payment-safety migrations prepared for the User App do not drop or replace the triggers/grants named above, and propose one combined apply order.
5. Confirm whether Supabase Realtime `postgres_changes` on `bookings` is used by any app; after 002 verify on an isolated copy that realtime payloads no longer carry `completion_otp` to workers.
6. On an isolated copy (never production): apply 001, 003, then 002; deploy the staged edge function to that copy only; test 5 wrong codes → lock, 3-second spacing, two parallel requests with the same and different codes, Admin reset with reason, reassignment mid-lock; run End OTP (legacy + V2), admin OTP completion, admin status change, customer rating-to-reveal, and a forged worker completion (must fail with no payout). Report results.
7. Confirm `otp-v2-gateway` attempt limits for V2 bookings and that no other caller relies on the edge function's old error text other than `Invalid OTP`.
Return a report only. Production apply requires the owner's explicit approval.

## Not covered here (separate findings / approvals)
- `admin_complete_booking_with_otp` labels completions `completed_by='worker'` (kept for payout compatibility; now audit-logged).
