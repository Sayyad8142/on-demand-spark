# WORKER-SECURITY-OTP-0612 — Closing OTP (WM-LIVE-01, WM-LIVE-08)

**Status: staged, NOT applied.** Nothing was executed on the shared database, no function was deployed, no booking/OTP/payout touched.

## Live state (read-only, 2026-12-06)
- `authenticated` and `anon` have SELECT on `bookings.completion_otp`; RLS lets the assigned worker read their booking row → worker can read the customer Closing OTP (WM-LIVE-08).
- `bookings_worker_update_assigned` / `bookings_update_own_firebase` allow updates; `guard_booking_completion_source` only checks labels and `guard_booking_sensitive_fields` does not protect `status`, `completion_source`, `completed_by`, `otp_verified_at`, `completed_at` → a worker (or customer) can write `status='completed', completion_source='otp', completed_by='worker', otp_verified_at=now()` and fire both payout triggers (WM-LIVE-01).
- Duplicate earnings are already prevented by `worker_payouts_booking_id_unique`; the payout triggers fire only on the transition into `completed`.
- Worker App source never reads `completion_otp`, never uses `select("*")` on bookings, and completes only via `complete-booking-with-otp` (service role, verifies login, assignment, OTP, state) or `otp-v2-gateway`.

## Files (apply in this order, each in its own transaction)
1. `001_completion_lock.sql` — trigger `aaa1_guard_booking_completion_lock`: only service_role, direct DB sessions or `is_admin()` may move a booking into `completed`, change completion evidence/`completion_otp`, or re-open a completed booking. Admin (non-service) completions are logged to `booking_events` (`admin_completion`). Revokes `update_booking_status` from app logins. Rollback: `001_completion_lock_ROLLBACK.sql`.
2. `002_completion_otp_column_lock.sql` — replaces table-wide SELECT for `anon`/`authenticated` with SELECT on every column except `completion_otp`; adds `admin_get_booking_completion_otp(uuid)` (admin-only). Customer rating-to-reveal (`submit_worker_rating_verified`, SECURITY DEFINER) is unchanged. Rollback: `002_completion_otp_column_lock_ROLLBACK.sql`.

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
6. On an isolated copy (never production): apply 001 then 002; run End OTP (legacy + V2), admin OTP completion, admin status change, customer rating-to-reveal, and a forged worker completion (must fail with no payout). Report results.
Return a report only. Production apply requires the owner's explicit approval.

## Not covered here (separate findings / approvals)
- No attempt limit on Closing OTP guesses in `complete-booking-with-otp` (4 digits) — recommended next fix, needs approval.
- `admin_complete_booking_with_otp` labels completions `completed_by='worker'` (kept for payout compatibility; now audit-logged).
