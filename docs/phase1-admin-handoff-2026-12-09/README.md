# WORKER-MASTER-FIX-0912 — shared backend requirements

**Staged requirements only. No production migration, function deployment or live data change was made.**

## W09-03 Closing OTP completion

The existing staged package remains `docs/security-fixes-2026-12-06/closing-otp/`. Offline PGlite tests execute the actual staged SQL and prove that the unfixed model permits forged completion and OTP reads, while the staged lock refuses direct status/evidence changes, duplicate completion, re-opening and OTP access. This is not proof of the hosted shared database.

Admin must verify the current User App/Admin completion paths, then test and approve the documented order: `001_completion_lock.sql` → `003_closing_otp_attempt_protection.sql` → staged legacy completion gateway. Apply `002_completion_otp_column_lock.sql` only after all app-role OTP/full-row reads are removed and realtime is tested. Keep OTP V2 off until its hosted contract is supplied and uses the same transactional verifier. Required real-database tests: concurrent correct/wrong attempts, five-wrong and lifetime locks, reassignment, Start OTP, replay, Admin recovery, rollback and payout-trigger uniqueness.

## W09-05 bank correction compatibility

Worker commit `74979daa` and the current client follow `can_edit`, map `review_required` to shared-account verification, hide provider text and send no worker/beneficiary ID in a shared-verification request. The staged backend is exactly `docs/bank-beneficiary-fix-2026-12-08/001_bank_edit_and_shared_requests.sql`; rollback is beside it. The focused Worker tests confirm duplicate review can remain editable only when the server says so, and shared accounts never become payout-ready from the request alone.

Admin still owns the duplicate Get Beneficiary lookup, exact account/IFSC/holder/status/eligibility checks, submission-version/concurrency guards, destination versioning and masked approval dashboard. Shared-account payouts stay OFF pending written provider/compliance approval. Do not activate the staged SQL before backup and isolated concurrency/payout-snapshot tests.

## W09-09 bank details must never block work

Confirmed backend evidence in the read-only backup `docs/backups/acceptance-functions-2026-11-07/accept_booking_authoritative.sql:40-43` refuses Accept when legacy `workers.payout_ready` is false. Other legacy source readers with the same obsolete assumption are `supabase/functions/booking-notifications/index.ts` (eligibility reasons and dispatch filter), `get-pending-worker-bookings`, `notify-next-tier`, `send-fcm` and `admin-token-health`. These files were not edited or deployed from Worker.

Admin must obtain the current hosted definitions and remove only payout/bank readiness as an eligibility condition from every dispatch, offer, ON and Accept path. Preserve approval, account blocked/active, availability, busy, community, service, working-slot, notification and operating-hours rules. Keep payment readiness and held earnings visible for payouts only. Test each path with no bank, pending registration, duplicate review, rejected bank and verified bank: work eligibility must be identical, while unsent earnings remain held.

## W09-10 strict acceptance deadline and identity

The same read-only core (`accept_booking_authoritative.sql:85-92`) allows some non-open offers for 90 seconds. The staged wrapper `docs/favorite-worker-fixes-2026-11-24/try-accept-hardening.sql:51-57` correctly refuses missing/expired/non-open offers before calling the core, but Admin must prove every current acceptance variant enforces the same rule under the booking/request locks, including legacy, v2 and native calls.

Requirements: authenticate the worker from the session; lock booking and the exact own `booking_request_id`/generation; require `pending|sent|queued` and non-null `timeout_at > now()`; make an expired tap unable to accept a newer generation; use one atomic conditional assignment; return the existing terminal closed/taken codes; preserve idempotent replay only for the same worker/booking/generation. No client deadline authorizes acceptance. Test simultaneous workers, same-worker replay, stale generation, delayed token refresh, redelivery and expiry at the exact boundary.

## W09-11 assignment-time commission snapshot

The read-only core sets assignment fields but no fee snapshot (`accept_booking_authoritative.sql:114-128`), while legacy completion code reads the community's current fee at completion. A fee change between booking/assignment and completion can therefore change historical earnings.

Admin must version an immutable assignment-time commercial snapshot: booking price, community ID, configured `platform_fee_percent`, calculated fee/net, currency and source rule/version. Capture it in the same transaction and lock as assignment; all completion/earnings/payout readers must use that snapshot, never today's community fee. Existing bookings need an explicitly audited backfill policy (original evidence where available, otherwise flagged for review), not a silent current-fee rewrite. Preserve configured community percentages, tips/incentives, first-ten instant allowance, 8 PM IST schedule and all payout counters/routing.

Test 0% and nonzero fees, fee changes after assignment, replay/duplicate completion, reassignment, historical rows, cancellation/refund and Admin reconciliation. Verify Worker earnings and User/Admin amounts read the same snapshot. Migration and rollout require a recoverable backup and separate owner approval.
