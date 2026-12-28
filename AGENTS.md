# Architecture rules

- Payout-only reads and native notices use verified-session worker identity, shared payoutRefresh invalidation, finite event lifetimes and attempt-aware ordering; bookingPayoutRead follows own-worker cursors with exact IDs. Why: account changes, offline delivery and compact history limits must not leak data, replay alerts or mislabel older bookings.

<!-- LOVABLE:BEGIN -->
- Offer presentation uses request + deadline generations; rejection escalation is server-only, native OwnOfferPreflight reads verified-session own rows, and acceptance claims are single-flight across bookings. Why: retries must not steer dispatch, extend deadlines, or use another worker's offer.
- Final favorite-v1 uses UUID/null generation equal to committed request_id, pending-only actionable status, and explicit favorite_state/offer_state; repeated winner responses suppress new-win effects. Why: delivery states and replayed success must not authorize or replay work.
<!-- LOVABLE:END -->

- Signup: OTP → inactive Admin draft → confirmed bank candidate → atomic ID-only completion; Phase 1: explicit manual-only backend opt-in; RPD OFF. Existing-worker work stays bank-independent; preserve historical UPI. Why: signup must not authorize payouts.

- Worker localization uses i18next resources and display-only helpers in `src/i18n/display.ts`; never translate stored IDs, RPC inputs, comparison strings or server contracts. Why: language selection must not change booking, payout or authentication behavior.
- Worker language is subscribed through React and persisted in localStorage plus Capacitor Preferences before initial rendering. Why: switching must be immediate and survive logout and native restarts.

- Booking offer lifecycle is logged append-only in `booking_offer_events` (unique per booking_request_id + event_type): device events via the `ack-booking-delivery` edge function, server events (push_sent, final status) via a trigger on `booking_requests`. Why: one deduped, auditable timeline per offer without touching dispatch or acceptance logic.
- Offer telemetry is fire-and-forget and must never block or alter Accept/Reject; accept/reject RPCs remain the sole authority for assignment. Why: telemetry failures must not cost workers bookings.
- Worker rejections go through `reject_booking_offer` (worker taken from the session server-side, refuses expired/assigned offers, idempotent); the legacy `reject_booking_request` is a guarded wrapper that refuses a supplied worker id that differs from the session, and the tier logic lives in service-role-only `_reject_booking_request_core`. Clients show "rejected" only on `confirmed: true`. Why: no client may name another worker or claim an unconfirmed rejection.
- OTP V2 client logic lives in `src/lib/otpV2.ts` + `src/lib/otpCompletionFlow.ts` behind a rollout switch (off = original legacy lifecycle). Legacy completion is reachable in V2 mode only when the same gateway answer is LEGACY_BOOKING; the per-booking mode cache is memory-only, short-lived and display-only. Why: a stale or guessed mode must never authorize the legacy path.
- Closing OTP DB fixes are staged in `docs/security-fixes-2026-12-06/closing-otp/` (completion lock first, column lock only after User App/Admin drop direct OTP reads) and tested offline via PGlite in `src/test/security/`. Why: shared database changes need Admin verification and owner approval.
- Frontend tests run with `bun run test` (vitest, jsdom). Why: OTP safety scenarios are covered by mocked-gateway tests.
- Worker App booking reads use `WORKER_BOOKING_COLUMNS` (never `select("*")` on bookings) and the Worker booking type omits `completion_otp`. Why: workers must never load customer OTP values, and a later server-side lock on that column must not break worker reads.
- First-time setup decisions (setup gate, booking channel, optional popup choices, battery fallback after a settings attempt) use `src/lib/setupGate.ts`; re-read OS status, never treat skips as grants. See `src/lib/AGENTS.md` for card/cache/speech boundaries. Why: optional setup must not trap workers or fabricate readiness.
- Delivery confirmations (push_received, popup_shown, worker_seen) authenticate with the signed ack_token first; on 401 (`invalid_or_expired_ack_token`), missing or expired token they retry once, with the same body minus `ack_token`; 403 identity answers and `skipped` 200s are final and never count as delivered with the worker's Supabase session JWT (no ack_token, no worker_id); Accept/Reject taps never use the fallback. Why: the receiver must derive identity from a verified login, never from a phone-supplied id.
- Worker updates read the public Admin decision with installed build metadata and expiring checks, but never block booking acceptance in JS/native. Timed dismissal lasts one foreground session; keep booking routes mounted and yield to offers/active work/OTP. Why: recommendations must not prevent compatible workers from working.
- App icons are generated from `branding/app-icon-master.png` by `scripts/generate-app-icons.sh` (`bun run icons:generate`); never hand-edit generated icon files. Why: one master keeps launcher, web and store icons identical.
- 4-digit Start OTP (worker) calls only the DB RPC `verify_start_otp` via `src/lib/startOtp.ts`; which button shows is decided per booking by the server flag `start_otp_required` (unflagged = legacy End OTP unchanged), and the End OTP screen redirects flagged unstarted bookings to Start. Worker identity comes from the session, the code is never logged/stored, and "started" is only read back from the server. Why: the server is the sole authority for starting a booking.
- Training video: `trainingVideo.ts` + admin settings; hidden on OFF/error/offer/active booking/background. Shorts link or YouTube picture shape → portrait, else landscape. Why: bookings win; never crop.
- Start OTP reminders use StartOtpAlarmEngine's account-scoped single native player, server acceptance/date plus monotonic time, finite milestones and continuous foreground media playback; server-state events cancel, boot never blindly starts audio, completion speech yields while Start is pending. Why: prevent stale/replayed/overlapping audio without touching OTP authorization or dispatch.
- Late-acceptance refusal (P0001 `BOOKING_ACCEPTANCE_CLOSED:`) is recognised only by `src/lib/acceptanceClosed.ts` (web) and the same prefix check in the native alert/overlay; it closes the offer, clears the queue, never retries, and touches no OTP path. Why: the server alone decides operating hours; the app only reacts.
- Accept decisions go through `src/lib/acceptOutcome.ts` (won/closed/gone/retry) and the device-wide claim in `src/lib/deviceAcceptLock.ts` (JS coordinator + native `OfferQueue` via OverlayPlugin `claimAcceptance`); retryable failures keep an unexpired offer open. Why: one Accept per booking per phone and network blips must not cost workers bookings.
- Offers arrive only via booking_requests realtime, FCM and `useBookingPollingFallback` (single backup poller, also on resume/reconnect). Why: duplicate pollers waste battery and the old bookings-INSERT listener bypassed dispatch order.

- Payout presentation reads only own-session financial RPCs; Profile earned totals require a complete earning ledger, while pending/processing/held/failed use server summaries without overlapping sums. Provider/rail/execution and mode are server-owned; disabled/held/unready schedules stay hidden, historical destinations stay immutable and paid needs valid server confirmation. Why: provider changes must not alter payout policy, invent money or promise unapproved transfers.
- Worker account linkage is server-only: the app never writes `workers.id`/`user_id`/`phone` or re-links by phone; recovery codes are recognised only by `src/lib/workerLinkage.ts`, and the staged DB guard/recovery RPC lives in `docs/security-fixes-2026-11-10/worker-linkage/`. Why: a matching phone number must never hand a worker's bookings and payouts to another login.
- Reported app version/build comes from `src/lib/installedVersion.ts`; heartbeats send login JWT + own worker_id. `worker-heartbeat` is recovered production code + watch-only audit (backup in `docs/security-fixes-2026-11-11/update-system/heartbeat-watch-only/`); never deploy the old copy. Why: it drops reachability, token repair and missed-offer recovery.
- Practice bookings: local `practiceBooking.ts`; no login/build-specific client gate. Server OFF stays authoritative; staged sender checks existing approval/legacy/blocking/active eligibility before claiming and before Firebase. See sender AGENTS. Unknown sends retain polling; native practice yields to real offers. Why: protect accounts and real bookings/payments.
- Alerts: nativeOverlayPayload + AlertPresentationRules + BookingNotifications; expiry/visible-only ACK. Why: no false claims.
- Native 10-min alert lock: released only on server-confirmed end of that booking (`bookingEndRelease.ts`); cancel/reassign pushes only drop the offer. Why: pushes are unverified hints.
- Alarm retries require playback ACKs. Why: queued starts may fail.
- `worker_phone_exists` only after phone-code verification. Why: server answers only for the verified phone.
- Inactivity reminder: see `src/lib/AGENTS.md`. Why: opens must be real and reminders never compete with bookings.
- Only `supabase/deploy-allowlist.json` functions may live in `supabase/functions/` (tested). Why: never overwrite Admin functions.
- Worker-facing Edge functions take worker identity only from `_shared/workerAuth.ts` (verified session → own `workers` row) and ignore supplied worker/user IDs or decoded token claims. Why: forged tokens previously read or wrote as another worker.
- Admin-only Edge diagnostics verify the caller JWT and `is_admin()` through `_shared/adminAuth.ts` with a caller-scoped client before constructing a service-role client. Why: service credentials must never authorize or run before identity and role verification.
- Public `flats`/`app_config` restrictions are two-stage: deploy minimal readers first, release User/Admin compatibility source, then restrict base tables after oldest-installed-app checks. Customer own-flat size requires Firebase verification, never `auth.uid()` or a supplied flat ID; conflicting Admin privacy packages must not be stacked. Why: tighten anonymous access without breaking registration, booking admission or installed native apps.

- Admin completion policy (Start required for Admin End-OTP completion; reasoned emergency override otherwise) is staged in `docs/step-counter-removal-2026-12-15/admin-otp-policy/` and proven offline by `src/test/security/adminCompletionPolicy.test.ts`; the Worker app never calls Admin completion RPCs. Why: Admin-owned database rules are prepared here but executed only with owner approval.

## Development workflow

For every development task in this repository:

1. Check Git status and the current branch. Fetch the latest GitHub changes and fast-forward the base branch when safe. Preserve local work and flag any divergence before proceeding.
2. Review the existing feature, its callers, and applicable project rules before editing.
3. Create a separate branch from the synchronized base. Keep changes focused on the requested task.
4. Run relevant tests and verify the build. Use offline tests by default and report any checks that could not run.
5. Preserve existing backend connections, secrets, and production configuration.
6. Open a GitHub pull request for completed changes. Summarize what changed and how it was verified in plain language.
7. Wait for the repository owner’s explicit approval before merging into `main`.
8. After an approved merge, confirm the merged revision is on GitHub’s `main` and share the PR link and commit for the owner to verify in the original Lovable Preview.

Explicit approval is required before publishing, deploying Edge Functions, executing database migrations, modifying production data, or disclosing secrets. Merge approval covers the merge only. Keep credentials out of reports, logs, and pull requests.

Keep reports short and clear. State what changed, which checks passed, and what still needs approval or verification.

- Missed-booking diagnostics bind both session worker and offer identifiers in the handler and RLS; retain nested legacy snapshots and generic errors. Why: caller user IDs must not attribute or reveal another worker’s diagnostics.

- Hybrid bank scans keep local recognition primary, field confidence conservative, public IFSC lookups limited to branch metadata, and external vision settings/transport staged OFF until owner-approved consent, budget and retention verification. Why: accuracy improvements must never disclose bank images, invent certainty or authorize financial actions.

- Worker telemetry rules: src/lib/AGENTS.md. Why: keep Admin corrections separate.
