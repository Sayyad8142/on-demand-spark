# Architecture rules

<!-- LOVABLE:BEGIN -->
- Offer presentation uses request + deadline generations; rejection escalation is server-only, native OwnOfferPreflight reads verified-session own rows, and acceptance claims are single-flight across bookings. Why: retries must not steer dispatch, extend deadlines, or use another worker's offer.
- Final favorite-v1 uses UUID/null generation equal to committed request_id, pending-only actionable status, and explicit favorite_state/offer_state; repeated winner responses suppress new-win effects. Why: delivery states and replayed success must not authorize or replay work.
<!-- LOVABLE:END -->

- Signup QR/manual selection is presentation-only and shares the existing UPI value, decoder and validation. Why: changing the visible option must not change payout or signup requirements.

- Worker localization uses i18next resources and display-only helpers in `src/i18n/display.ts`; never translate stored IDs, RPC inputs, comparison strings or server contracts. Why: language selection must not change booking, payout or authentication behavior.
- Worker language is subscribed through React and persisted in localStorage plus Capacitor Preferences before initial rendering. Why: switching must be immediate and survive logout and native restarts.

- Booking offer lifecycle is logged append-only in `booking_offer_events` (unique per booking_request_id + event_type): device events via the `ack-booking-delivery` edge function, server events (push_sent, final status) via a trigger on `booking_requests`. Why: one deduped, auditable timeline per offer without touching dispatch or acceptance logic.
- Offer telemetry is fire-and-forget and must never block or alter Accept/Reject; accept/reject RPCs remain the sole authority for assignment. Why: telemetry failures must not cost workers bookings.
- Worker rejections go through `reject_booking_offer` (worker taken from the session server-side, refuses expired/assigned offers, idempotent); the legacy `reject_booking_request` is a guarded wrapper that refuses a supplied worker id that differs from the session, and the tier logic lives in service-role-only `_reject_booking_request_core`. Clients show "rejected" only on `confirmed: true`. Why: no client may name another worker or claim an unconfirmed rejection.
- OTP V2 client logic lives in `src/lib/otpV2.ts` + `src/lib/otpCompletionFlow.ts` behind a rollout switch (off = original legacy lifecycle). Legacy completion is reachable in V2 mode only when the same gateway answer is LEGACY_BOOKING; the per-booking mode cache is memory-only, short-lived and display-only. Why: a stale or guessed mode must never authorize the legacy path.
- Frontend tests run with `bun run test` (vitest, jsdom). Why: OTP safety scenarios are covered by mocked-gateway tests.
- Worker App booking reads use `WORKER_BOOKING_COLUMNS` (never `select("*")` on bookings) and the Worker booking type omits `completion_otp`. Why: workers must never load customer OTP values, and a later server-side lock on that column must not break worker reads.
- First-time setup decisions (setup gate, booking channel, optional popup/activity choices, battery fallback after a settings attempt) use `src/lib/setupGate.ts`; re-read OS status, never treat skips as grants. See `src/lib/AGENTS.md` for card/cache/speech boundaries. Why: optional setup must not trap workers or fabricate readiness.
- Worker reachability rules (connection vs availability vs eligibility, proposed watchdog/dispatch rules) live as pure display-only functions in `src/lib/workerReachability.ts`; backend changes are specified in docs handoffs, never edited under `supabase/functions/` from this project. Why: saving a function file auto-deploys it to production.
- Worker Focus diagnostics rules live as pure functions in `src/lib/workerDiagnostics.ts`; events queue on the phone in `src/lib/diagnosticsSync.ts` and stay local until `DIAGNOSTICS_SERVER_SYNC_ENABLED` is turned on after the staged receiver is approved. Why: diagnostics must never write to production or change availability before backend approval.
- Delivery confirmations (push_received, popup_shown, worker_seen) authenticate with the signed ack_token first; on 401/403, missing or expired token they retry once with the worker's Supabase session JWT (no ack_token, no worker_id); Accept/Reject taps never use the fallback. Why: the receiver must derive identity from a verified login, never from a phone-supplied id.
- Worker updates use public Admin `get_app_update_decision`: native build in `_build`, version/build metadata in `x-client-info`; `updateRuntime.ts` expires decisions, while `workSafety.ts` + `criticalOperations.ts` protect work. Why: preserve the RPC contract; OFF/failures unlock, required/newer builds and critical work stay safe.
- App icons are generated from `branding/app-icon-master.png` by `scripts/generate-app-icons.sh` (`bun run icons:generate`); never hand-edit generated icon files. Why: one master keeps launcher, web and store icons identical.
- 4-digit Start OTP (worker) calls only the DB RPC `verify_start_otp` via `src/lib/startOtp.ts`; which button shows is decided per booking by the server flag `start_otp_required` (unflagged = legacy End OTP unchanged), and the End OTP screen redirects flagged unstarted bookings to Start. Worker identity comes from the session, the code is never logged/stored, and "started" is only read back from the server. Why: the server is the sole authority for starting a booking.
- Mandatory-availability rules (what counts as a real slot, ON gating, setup redirect) live as pure functions in `src/lib/availabilityGate.ts`; the ON switch re-reads saved slots at tap time and placeholder values never count. Why: a worker must never go ON without real saved slots, and cached or junk data must not decide it.
- Training video: `trainingVideo.ts` + admin settings; hidden on OFF/error/offer/active booking/background. Shorts link or YouTube picture shape → portrait, else landscape. Why: bookings win; never crop.
- Start OTP reminders use StartOtpAlarmEngine's account-scoped single native player, server acceptance/date plus monotonic time, finite milestones and continuous foreground media playback; server-state events cancel, boot never blindly starts audio, completion speech yields while Start is pending. Why: prevent stale/replayed/overlapping audio without touching OTP authorization or dispatch.
- Worker reconnection reminder rules live as pure functions in `src/lib/reconnectReminder.ts` behind `RECONNECT_REMINDER_ENABLED`; only true foreground opens count, token problems go to admin follow-up, and nothing may change availability. Why: reminders must never alter dispatch and background wakes must not fake an app open.
- Late-acceptance refusal (P0001 `BOOKING_ACCEPTANCE_CLOSED:`) is recognised only by `src/lib/acceptanceClosed.ts` (web) and the same prefix check in the native alert/overlay; it closes the offer, clears the queue, never retries, and touches no OTP path. Why: the server alone decides operating hours; the app only reacts.
- Accept decisions go through `src/lib/acceptOutcome.ts` (won/closed/gone/retry) and the device-wide claim in `src/lib/deviceAcceptLock.ts` (JS coordinator + native `OfferQueue` via OverlayPlugin `claimAcceptance`); retryable failures keep an unexpired offer open. Why: one Accept per booking per phone and network blips must not cost workers bookings.
- Offers arrive only via booking_requests realtime, FCM and `useBookingPollingFallback` (single backup poller, also on resume/reconnect). Why: duplicate pollers waste battery and the old bookings-INSERT listener bypassed dispatch order.
- Notification health rules: `src/lib/pushHealth.ts`; phone/server token mismatch = unhealthy. Why: stale tokens silently miss alerts.

- Payout display: legacy screens use pure `src/lib/payoutDisplay.ts` via `useWorkerPayouts` (Paid only with server `paid_at`, IST periods, server totals only); Cashfree IMPS summary, earnings and history read only `get_my_*` RPCs through strict `src/lib/hybridPayoutApi.ts` (top-level counters, no worker id sent) and render nothing on failure. Why: the app never invents payout data.
- Worker account linkage is server-only: the app never writes `workers.id`/`user_id`/`phone` or re-links by phone; recovery codes are recognised only by `src/lib/workerLinkage.ts`, and the staged DB guard/recovery RPC lives in `docs/security-fixes-2026-11-10/worker-linkage/`. Why: a matching phone number must never hand a worker's bookings and payouts to another login.
- Availability spoken help: `src/lib/availabilityVoice.ts` + `useAvailabilityGuide` (native TTS → browser speech → English); tap-only, tap again stops, stops on leave/background. Why: never overlap, auto-play or touch slots/dispatch.
- Update safety: "may I interrupt" is decided only by `src/lib/workSafety.ts` (offer, active status, OTP routes, bookings not loaded = busy), shared by Play prompts and OTA; OTA rules in `src/lib/otaSafety.ts` + native `OtaRules.kt` (HTTPS allow-list, SHA-256/size, activate only when idle, failed versions never retried) behind `OTA_DELIVERY_ENABLED`. Why: updates must never cost a booking or OTP step.
- Reported app version/build comes from `src/lib/installedVersion.ts`; heartbeats send login JWT + own worker_id. `worker-heartbeat` is recovered production code + watch-only audit (backup in `docs/security-fixes-2026-11-11/update-system/heartbeat-watch-only/`); never deploy the old copy. Why: it drops reachability, token repair and missed-offer recovery.
- Home display: `src/lib/homeSummary.ts`; cards read-only, hide failing parts. Why: no unconfirmed readiness/money.
- Practice bookings: local `practiceBooking.ts`; `PRACTICE_PUSH_ENABLED` stays off until approved. Pilot builds send only via `practiceTestBuild.ts`. Sender rules: `docs/test-booking-training-2026-11-11/sender/AGENTS.md`. Unknown sends retain receipt polling; native practice skips BackendSync/OfferQueue and yields to real offers. Why: never touch real bookings/payments.
- Alerts: nativeOverlayPayload + AlertPresentationRules + BookingNotifications; expiry/visible-only ACK. Why: no false claims.
- Native 10-min alert lock: released only on server-confirmed end of that booking (`bookingEndRelease.ts`). Why: finished bookings must not block offers or touch dispatch.
- Alarm retries require playback ACKs. Why: queued starts may fail.
- `worker_phone_exists` only after phone-code verification. Why: server answers only for the verified phone.
- Only `supabase/deploy-allowlist.json` functions may live in `supabase/functions/` (tested). Why: never overwrite Admin functions.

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
- Revised UPI-then-bank payout policy display lives in `src/lib/upiPayoutPolicy.ts` behind `UPI_POLICY_UI_ENABLED` (off) and renders only when Admin's `get_my_payout_summary` reports an enabled `upi_programme` (provider razorpayx) with server counts. Why: the live backend still runs Cashfree-only first-ten/8 PM; the app must never announce a policy the backend does not execute.
