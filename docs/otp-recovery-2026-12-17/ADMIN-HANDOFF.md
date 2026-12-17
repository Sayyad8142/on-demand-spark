# Coordinated Admin handoff — approval required

Do not execute SQL or deploy functions from this Worker project. The Dashboard snapshot reviewed is 8fdc3c0a.

## Required Panel changes

WorkerDetail's current Reset OTP action only shows “Reset OTP functionality coming soon”; it is not a booking-level recovery flow. No active Panel call to the Start or End reset RPC was found. Add separate Start and End reset actions on a booking, requiring a 5–500 character reason and explicit confirmation. Call `admin_reset_start_otp(p_booking_id,p_reason)` or the unchanged two-argument `admin_reset_closing_otp_attempts(p_booking_id,p_reason)` using the Admin's own login, never a service key in the browser. Check `success`/`ok`, handle `REASON_REQUIRED`/`NOT_RESETTABLE`, and refresh booking and lock status. A reset never starts/completes a job, reissues an OTP, extends expiry or creates earnings.

The old one-argument Start reset signature remains callable but returns REASON_REQUIRED after verifying Admin identity; an unreasoned reset cannot be retained while satisfying the approved requirement. Show booking/stage/Admin/reason/previous attempts/timestamp from `otp_admin_reset_log` through a separately reviewed Admin-only reader (direct worker access remains denied). This reader and actual Panel controls must be added in the Dashboard project; not implemented here.

## Release sequence

1. Back up the six production function definitions under baseline and verify the five MD5 guards in 001_policy.sql still match. Export counter rows and audit logs privately using the owner’s database backup process. Do not include OTP secrets in reports.
2. Review existing locks with the aggregate query in REPORT.md. Obtain explicit SQL/Edge deployment approval. Rehearse the transaction and rollback against a production-shaped disposable copy, including existing triggers/extensions/RLS, not only synthetic fixtures.
3. Apply 001_policy.sql once. It retains old callable signatures and imports Start locks as explicit legacy holds, retains End lock timestamps, and never changes booking statuses during migration. New tables are inaccessible to workers/anonymous callers; only server routines may write.
4. Deploy the prepared Admin-owned complete-booking-with-otp.index.ts from the Dashboard, not from Worker supabase/functions. It preserves existing verified-login/own-worker/assignment checks and forwards request_id to the transactional verifier. Verify hosted parity, idempotent replay and both old/new installed clients with isolated worker sessions before release.
5. Add and exercise the Panel reasoned reset controls. Do not recover completed/cancelled historical bookings. Release Worker only after this coordination and real Android checks.

## Compatibility boundaries

Legacy Start `verify_start_otp(uuid,text)` and End `_closing_otp_verify_and_complete(uuid,uuid,text)` enforce the same new ledger policy without request identifiers. Their original error codes remain; old apps may continue to show older text and enabled buttons, but cannot bypass server locks. Their three-second spacing protects click bursts, but cross-timeout exact replay protection requires the updated Worker and request-aware Edge. New Worker calls legacy verification only when the status RPC is explicitly missing; authentication/server/malformed status failures never fall through. No automatic fallback on a failed new verification call.

OTP V2 stays OFF. The reviewed Dashboard gateway references `verify_booking_start_otp_hash`, `verify_booking_completion_otp_hash`, `admin_booking_otp_recovery` and `otp_v2_finalize_issuance`; none exists in the live database query on 17 Dec. No claim of V2 compatibility is made and it must not be enabled with this package. The existing V2 no-legacy-on-failure protections stay intact.

## Rollback

First restore the previously deployed Dashboard completion Edge source so it no longer sends request-aware RPCs. Then execute ROLLBACK.sql after approval. Original functions are restored, new status/Start request endpoints are removed and End request execution for service_role and new Admin reset routes for authenticated are revoked; new workers detect missing status and use restored calls. Retain ledger/receipts/reset history. Rehearse rollback ordering in the disposable copy; old policies will again apply (Start five-attempt non-timed lock, End fifteen-minute lock). Never delete audit history or modify completed bookings during rollback. The rollback intentionally retains non-exposed helper functions and tables.
