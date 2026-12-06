# DIDI-NOW-CLOSING-OTP-SECURITY-V2-0612

**Status: staged, NOT applied.** This package responds to `ADMIN-CLOSING-OTP-FINAL-VERIFY-0612`. No migration was executed, no function was deployed, and no booking, OTP, payout or production setting was changed.

## Corrections in V2

### 001 — completion lock
`001_completion_lock.sql` now protects both INSERT and UPDATE, independently of the Start OTP switch:
- Non-trusted callers cannot insert an already-completed booking or insert fabricated completion evidence.
- Only service_role, direct database maintenance sessions or `is_admin()` may complete/re-open a booking or change completion evidence.
- `worker_collected_payment` cannot be changed by an app worker/customer after completion. Legitimate collection before completion remains available; trusted server/Admin corrections remain available afterward.
- Existing authoritative payout triggers remain the only payout creators. Admin completion is still audited.
- Rollback: `001_completion_lock_ROLLBACK.sql`.

### 002 — Closing OTP column lock
`002_completion_otp_column_lock.sql` is unchanged. It removes app-role access to `bookings.completion_otp`, preserves other explicitly granted columns and adds an admin-only reader. Customer rating-to-reveal remains unchanged.
**Still NO-GO** until the Admin Panel and User App stop direct OTP/full-row reads and realtime is tested on an isolated copy.
Rollback: `002_completion_otp_column_lock_ROLLBACK.sql`.

### 003 — attempt protection
`003_closing_otp_attempt_protection.sql` preserves the original five-wrong/15-minute lock and three-second spacing, and adds:
- Ten lifetime incorrect attempts per booking before `OTP_LIFETIME_LOCKED`; audited Admin recovery is then required.
- `lifetime_failed_count` and `lifetime_locked_at` survive temporary-lock expiry, app restart, device/login changes and worker reassignment.
- `START_NOT_VERIFIED` when `start_otp_required=true` but authoritative Start OTP evidence (`started_at` plus started state) is absent. Unflagged legacy bookings retain their existing completion states.
- One booking-row lock around assignment, status, Start OTP, limits, verification and completion. No OTP value or payout row is written to the attempt tables.
- `admin_reset_closing_otp_attempts` clears temporary and lifetime counters only with an Admin reason of at least five characters and writes an audit row.
- Rollback: `003_closing_otp_attempt_protection_ROLLBACK.sql` (restore the prior hosted function first).

### Staged legacy completion function
`edge-function/complete-booking-with-otp.index.ts` stays outside `supabase/functions`.
- Calls only `_closing_otp_verify_and_complete` for booking completion.
- Contains no `createOrFetchPayout`, no `worker_payouts` insert, no UPI payout routing and no “missing payout restored” behavior.
- Reads an existing payout only for the existing success display. A replayed historical completed booking with no payout returns `payout: null` and creates nothing.
- Returns `OTP_INCORRECT`, `OTP_LOCKED`, `OTP_LIFETIME_LOCKED`, `OTP_TOO_FAST`, `START_NOT_VERIFIED`, assignment/status errors and retry timing to the existing translated Worker UI.
- Existing booking history/event writes remain. Existing database triggers and the Cashfree payout engine alone create earnings/payouts.

### Newer OTP gateway
See `OTP-V2-GATEWAY-CORRECTION.md`. V2 is off by default; the live hash RPC is missing. No signature or gateway implementation was guessed. Admin must supply the hosted source/hash contract and refactor V2 to the same transactional completion engine before enabling it.

## Deployment order (approval required)

1. On an isolated copy of the real shared schema, apply `001_completion_lock.sql`; run forged INSERT/UPDATE, collection and Admin workflow tests.
2. Apply `003_closing_otp_attempt_protection.sql`; run legacy and V2-compatible concurrency, lifetime, reassignment, Start OTP and replay tests.
3. Deploy the staged legacy function only to that isolated copy and run end-to-end completion tests.
4. Production order after separate owner approval: **001 → 003 → staged legacy function**. Do not deploy the function before 003.
5. Apply `002_completion_otp_column_lock.sql` only after every Admin/User App requirement below is satisfied and realtime is verified.
6. Keep V2 off until its separate Admin correction is implemented and tested. Do not enable mandatory update or change payout settings as part of this package.

## User App compatibility requirements

- Never insert a booking as `completed` or supply completion evidence during ordinary booking creation. Completion must use an authoritative server path.
- Do not write completion fields or change `worker_collected_payment` after completion. Pre-completion collection remains unchanged; post-completion corrections require trusted server/Admin handling.
- Do not create payouts from booking completion code. Preserve existing Cashfree routing, first-ten instant allowance, 8 PM IST consolidated payouts, commission/cutoff, cash/held settlement and historical records.
- Before 002, remove every app-role `completion_otp` read and every `select("*")`/unlisted `bookings` select. Closing OTP reveal must remain rating-to-reveal through `submit_worker_rating_verified`.
- Payment-safety migrations must preserve the completion/collection guards and authoritative payout triggers, must not re-grant table-wide `bookings` SELECT after 002, and must explicitly grant any newly added readable column.
- Coordinate one apply window with the User App payment-safety migrations: 001 first, then 003/function, then 002 only after compatibility is proven.

## Admin Panel verification prompt

Perform read-only source verification first; use an isolated database copy for execution tests. Do not migrate or deploy production.

1. Confirm the direct OTP reads in `src/pages/Dashboard.tsx` and `src/components/bookings/BookingsList.tsx`, and every unlisted/`select("*")` bookings read identified in the Admin report, are replaced before 002. Search for new occurrences too.
2. List every completion path and confirm it runs as service_role, postgres or a verified Admin. Test authorized Admin completion and customer rating-to-reveal.
3. Test an app-role INSERT with `status='completed'` while Start OTP is disabled: it must fail and create no earning. Test ordinary pending booking INSERT: it must still work.
4. Test collection before completion (allowed), app-role collection changes after completion (refused, no payout), and a trusted correction after completion (existing payout engine only).
5. Test five wrong attempts/15-minute lock, three-second spacing, ten lifetime wrong attempts, correct-code refusal while locked, and audited Admin reset. Repeat after reassignment and from two simultaneous requests.
6. With Start OTP required, Closing OTP before verified Start must return `START_NOT_VERIFIED`; after authoritative Start it must complete once. With Start OTP unflagged, legacy accepted/on-the-way/started flows must still work.
7. Replay a completed historical booking whose payout row is absent. The staged function must return success with no payout and must not insert one. Verify no `createOrFetchPayout` or direct payout insert remains.
8. Confirm User App payment-safety migrations preserve all named guards/triggers/grants and provide the combined apply order.
9. Test realtime payloads after 002 on the isolated copy; workers must not receive `completion_otp`.
10. For V2, provide hosted source and hash/RPC contracts and implement `OTP-V2-GATEWAY-CORRECTION.md`; do not simply create a guessed RPC name or enable the client switch.

## Offline tests and limits

Focused tests execute the actual staged SQL using PGlite against a model of the confirmed live rules. They cover unauthorized INSERT/UPDATE, collected-payment manipulation, temporary/lifetime limits, reassignment, Start OTP, replay, Admin recovery, rating-to-reveal, rollbacks and staged-function payout writes. See `TEST-RESULTS.md` for exact counts.

PGlite is not a copy of the real shared database and does not prove true multi-connection concurrency, realtime behavior or hosted-function deployment. Those remain release blockers. Start OTP business logic and timings were not changed.
