# Coordinated step-counter retirement — preparation only

No production migration, score/availability correction, function deployment, Admin production edit, payment change, publication or Play upload is authorized by this package.

**Start with `FINAL-PRODUCTION-APPROVAL-PACKAGE.md`.** It supersedes earlier counts, optional-policy language and execution sequences. Release remains NO-GO until the Admin OTP override is resolved, production execution is separately approved, Admin is integrated in its own project and signed/device verification passes.

## Existing Worker removal — preserved, not repeated

Worker source already removes active/passive tracking, movement timers/uploads/UI, activity onboarding, StepCounterPlugin, MovementTrackingService, ACTIVITY_RECOGNITION and FOREGROUND_SERVICE_HEALTH. Booking acceptance/state, cancellation/reassignment, notifications/overlays, OTP alarms, availability, earnings, commission and payout behavior remain outside this package's changes.

No movement-specific npm dependency existed. Shared Capacitor/WorkManager/notification dependencies remain for other features. No iOS target exists.

## Final approved policy preparation

The owner approved:

- Permanent retirement of automatic step penalties, including old-client submissions.
- Exclusion of precisely identified historical movement-origin incidents while retaining every record and genuine customer/Admin incident.
- Equal removal of only the +8/+3 heartbeat-age bonuses.
- Preservation of all other priority rules, manual availability and dispatch eligibility.
- Diagnostic reachability thresholds of 45 minutes and six hours.

Use only `database/final/`:

1. `000_final_read_only_preview.sql` — private per-worker read-only projection.
2. `001_final_score_policy.sql` — combined no-op movement trigger, exact history filter and heartbeat-bonus removal.
3. `003_final_connectivity_thresholds.sql` — diagnostic-only reachability; no availability/eligibility/priority write.
4. `002_final_recalculate_all_workers.sql` — one separately approved all-worker correction with private before/after output.
5. `004_final_verification.sql` — read-only fingerprint/history verification.

Legacy database 000/001/002/003/004/005 are retained only as history and marked superseded. Never run legacy 002/005 after final 002: the final correction already includes every step-affected worker exactly once.

Latest read-only production preview: 321 historical step events across 25 workers; five recent events across three workers. All 51 workers were projected; five are directly affected by the combined policy. Anonymous before/after values are in the final approval package. No live score changed.

## Heartbeat and notification compatibility

Retain authenticated WorkManager (minimum 15-minute, best-effort), launch/resume, push/token, boot and 30-minute JS connectivity. No replacement foreground service, sensor or aggressive polling is introduced.

Reachability is diagnostic, not manual availability or booking eligibility. Live auto-OFF controls inspected are OFF/no-op/observe-only; watchdog cron is inactive. Current dispatch freshness limit is 0, strict reachability OFF and uniform ranking ON. Non-uniform fallback still has freshness ordering and must not be silently changed.

Obsolete Worker completion, heartbeat and five-minute watchdog deploy folders/config entries are removed. Reviewed Admin replacements are staged in `edge-deploy/` with hashes and evidence; no live function was deleted or deployed. Actual numeric deployed versions/source hashes still require fresh exports.

## OTP blocker — root cause confirmed

The scheduled Maid discrepancy was an **Admin OTP-completion override**, not a Worker closing race. The Admin RPC verifies closing OTP but does not require Start verification. Five unsuccessful Start attempts, no Start release, no Start timestamp and an `admin_completion` audit event establish the mechanism.

Universal Start-before-End remains FAIL until the owner selects and separately approves the Admin policy. Do not backfill Start evidence, reset OTPs or rewrite historical completion. See `otp-investigation/ROOT-CAUSE.md`.

## Admin integration

`admin/retire-movement-ui.patch` applies cleanly to latest accessible Admin snapshot `7fd5e01f`. It replaces movement displays on four booking surfaces with authoritative lifecycle/OTP state and removes five movement-only modules plus their queries/subscriptions. Genuine incidents remain visible.

Previous disposable-copy checks: 807 Vitest tests, 26 Bun tests, build and typecheck passed. Those are not production Admin integration. Use `admin/ADMIN-INTEGRATION-PROMPT.md` in the actual Admin project and rerun complete checks/authenticated screens.

The inherited Cashfree test failure is intentionally excluded. Its extra GET is the expected account+IFSC duplicate lookup and the test expectation is outdated; see `CASHFREE-TEST-ROOT-CAUSE.md`. No payment source/test/configuration changed.

## Legacy compatibility and rollback

Keep all movement tables/columns/history and compatible endpoints. After final 001, legacy writes cannot generate movement-trigger penalties and exact late-arriving historical signatures are ignored by scoring. Optional authenticated no-write legacy endpoints remain outside auto-deploy paths and require separate approval.

Use `database/final/ROLLBACK.md`. Never restore movement penalties, old heartbeat bonuses or the five-minute watchdog as an emergency rollback. Application rollback needs a fresh higher Android version; Admin/Edge rollback needs actual reviewed backups. Do not restore stale scores or delete evidence.

## Android release

Current source remains 10.0.09 / 109. Confirm against all Play tracks/drafts. Use `docs/android-release-10.0.09-109.md` for exact Mac signing, AAB, certificate, bundletool and merged-manifest commands. Physical-device registration, availability, alerts, OTP, reassignment/cancellation, offline/reboot and simulated payout-notification checks remain mandatory. No real transfers or automatic publication.
