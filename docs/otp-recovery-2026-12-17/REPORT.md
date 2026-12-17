# Start and End OTP recovery — 17 December 2026

## Status

Implemented and tested in the Worker source and a staged server package. **Not deployed and not ready for production release** until Admin integration, approved migration/Edge deployment, hosted-worker verification and physical Android checks are complete. No production database writes, deployment, publication, Mandatory Update activation or financial transactions were performed. All prior reliability/performance work remains in the ancestry of this change.

## Previous versus prepared policy

| Rule | Production audited today | Prepared policy |
|---|---|---|
| Start wrong guesses | 5, non-timed lock on current code | 5, then 5-minute lock; 10 total wrong guesses requires Admin |
| End wrong guesses | 5, then 15-minute lock; 10 lifetime requires Admin | 5, then 5-minute lock; 10 total wrong guesses requires Admin |
| Spacing | 3 seconds | 3 seconds |
| Scope | Start current booking code; End booking lifetime | Separate Start and End booking ledgers, independent of worker/device/code generation |
| Reissue/reassignment | Start issuance resets old code counters | Ledger never reset by reissue or reassignment |
| Admin reset | Start reissues without reason; End reasoned reset | Independent reasoned reset with Admin/booking/stage/previous count/time audit, no reissue or status change |
| Worker display | Old errors, manual/auto verification still available | Actual returned remaining attempts, lock countdown, disabled manual/auto submission, support action |

After expiry, the server resets only the current five-guess window and retains the lifetime wrong count. At ten wrong guesses a correct code remains refused until authorized recovery. On successful verification the new ledger counters reset, while immutable request receipts and existing verification audit remain. A reset does not extend the code's expiry; an expired code still requires the existing authorized code-issuance process.

## Production read-only findings

Verified live function definitions, Start settings and counter schema; Start config is enabled, max_attempts=5, min_seconds_between_attempts=3, ttl_minutes=720. End verifier constants are 5/10/15 minutes/3 seconds. Existing identity, assignment, Start-before-End and completion transaction were retained in the staged functions.

There are exactly **two locked Start rows**, both with attempts=5: one cancelled booking with an unexpired code and one completed booking with an expired code. There are no current active End temporary locks or permanent End locks, and no orphan Start/End counter rows. No records were unlocked or changed. These aggregates do not identify the originally reported worker's booking.

Migration imports existing Start locked rows as `legacy_hold=true`, requiring explicit Admin recovery rather than silently interpreting an old permanent lock as expired. Terminal bookings are not resettable. Existing End lock timestamps and lifetime counters are retained without shortening an already-recorded lock. Historical guesses lost before this migration through old reissues cannot be reconstructed reliably; imported Start lifetime uses the actually recorded attempts, not invented history.

Production definition fingerprints are embedded as a transaction guard in 001_policy.sql. Drift aborts the migration before changes. The legacy Admin Start release/emergency completion paths were not redesigned; release is distinct from reasoned attempt reset and is not used by this Worker flow.

## Worker implementation

- `src/lib/otpAttemptPolicy.ts`: strict display snapshot, server-clock/elapsed countdown, no local unlock authority; legacy End 15-minute answers keep their actual duration, legacy Start durationless locks stay conservative.
- `src/hooks/useOtpAttemptPolicy.ts`: account/booking/stage-keyed status read, six-second bounded wait, focus/reconnect/shared resume/auth recovery, single expiry refresh, server READY required to enable verification. Cancellation/session generation blocks obsolete cache writes.
- `src/components/OtpLockoutNotice.tsx`: countdown and support dialer (existing 8008180018), reconnect/status retry control.
- `src/pages/StartBooking.tsx`, `src/pages/CompleteBooking.tsx`: manual and automatic verification disabled while locked or status cannot be verified; queued auto-submit timer cleared on lock; expiry never auto-submits the held code; actual remaining guesses shown.
- `src/lib/startOtp.ts`, `src/lib/closingOtpAttempts.ts`: preserve original callable/error contracts and expose new metadata/messages. End invoke has a fifteen-second bounded wait.
- `src/i18n/locales/{en,hi,te}.json`: new wrong-guess/lockout/status translations. The existing English support label remains “Contact & Support”. Screens otherwise retain their layout.
- Tests: `src/test/security/otpRecoveryPolicy.test.ts`, `src/hooks/__tests__/{otpLockoutScreens,useOtpAttemptPolicy}.test.tsx`, `src/lib/__tests__/otpAttemptPolicy.test.ts`.

Only opaque UUID request identifiers are retained in sessionStorage, scoped to account/booking/stage. OTP values, hashes, counters and unlock times are never stored there. Retrying an uncertain verification uses the same identifier; a server receipt clears it. Restart status comes from the server. New verification never falls back after a timeout/auth/server refusal; old calls are used only when the new status RPC is explicitly absent. An old server cannot provide the new policy; deployment coordination is mandatory.

## Server package (staged only)

`001_policy.sql` adds private/RLS-enabled `otp_attempt_policy`, `otp_verification_receipts`, `otp_admin_reset_log`; creates status/ledger/receipt helpers; replaces the legacy verifiers with wrappers; adds request-aware Start and service-only End verification; preserves issuance cryptography/expiry while removing code-reissue resets; adds reasoned Start and End Admin reset. Booking-row locking serializes verification, status, reset and reassignment. OTP checking and booking mutation stay inside the same database transaction. Failure during the transaction rolls back both the guess and receipt. A committed wrong guess still legitimately counts if its response is lost, but replaying that same request does not count it twice.

The prepared Dashboard `complete-booking-with-otp.index.ts` validates optional UUID request IDs, derives worker from verified login, keeps assignment checks and forwards lock metadata/receipt identity. It never initiates or repairs payouts. This file is outside Worker `supabase/functions`, so it cannot deploy accidentally. V2 is OFF and not certified: its hash verification/recovery/finalize RPCs were absent from the production query. Do not enable V2 in this release.

Legacy callers without a request id retain the backend locks and three-second spacing, but cannot gain exact uncertain-request replay protection retroactively. New Worker+updated Edge are required for that protection. Do not claim installed older apps acquire the new UI.

## Admin Panel compatibility

**Panel changes are required.** The reviewed Dashboard (8fdc3c0a) has a WorkerDetail “Reset OTP” placeholder that only shows “functionality coming soon”; no live booking-level Start/End reset integration was found. New independent booking controls, mandatory reason, confirmed response handling and an Admin-only audit reader need implementation in that project. The two-argument End reset contract stays intact; old one-argument Start reset explicitly returns REASON_REQUIRED, not a silent reset. See ADMIN-HANDOFF.md for exact RPCs, release order and rollback.

## Verification

- Isolated PostgreSQL: **19 tests passed**, including wrong 1–10, temporary/permanent correct-code refusal, expiry recovery, independent counters, Admin reason/identity/previous-count audit, no automatic start/completion, restart-style receipt replay, reassignment/reissue, malformed/auth-refused requests, exception rollback, Start prerequisite, duplicate payout guard and rollback.
- Client policy/screens: **25 tests passed** (5 parser, 16 actual-screen, 4 hook); all three languages, disabled manual/auto submit, actual wrong-code remaining messages, request UUIDs, stalled status, account switching, opaque-ID recovery and malformed/auth-refused status.
- Full regression: initial full run **191 files / 1,822 tests passed**. Final full run: **192 files / 1,832 tests passed**. Final account-generation guards and rollback retirement were then rechecked with **44 focused tests passing**, followed by a fresh production build and Android sync.
- Browser: actual Start/End screens rendered with isolated network responses in en/hi/te at 1280×1800; countdown/maximum support action/reconnection server READY and no automatic verification requests verified; zero page errors. Eight screenshots in `screenshots/`. This is not a hosted authenticated worker/device result.
- Independent review: two medium issues (legacy temporary End lock classification, rollback advertisement/routes) corrected and covered by parser/rollback checks. No second review claimed.
- Type checks: latest platform build entry OK. Production Vite build passed; known >500 kB chunk warning retained, no additional architectural optimization.
- Android Capacitor sync and permission/OTP marker verifier passed. **107 production files match Android SHA-256 copies**; ASSET-CHECKSUMS.json records them.
- Physical Android, full SDK native compilation, signed APK/AAB, hosted updated endpoint with authorized workers and oldest-installed builds: **pending, not passed**. No new native code was changed. Signing/versionCode remains 10.0.10 (110), provisional pending highest Play upload check.

## Required before production

1. Approve and coordinate the guarded SQL plus Dashboard-owned Edge deployment after disposable production-shaped rehearsal and private backups.
2. Implement and verify the Admin recovery/audit controls in Dashboard.
3. Exercise authorized isolated worker/customer test offers, existing-client compatibility, network loss after commit and rollback with real hosted functions.
4. Complete DEVICE-CHECKLIST.md, confirm highest Play versionCode, rebuild/sync on the signing Mac and sign using the existing upload key.

No pricing, payments, payout rules, dispatch/acceptance, availability, cancellation, scoring or Mandatory Update logic was changed. Diagnostic upload gates remain OFF. Release is **NOT READY** until these external checks/approvals are complete.
