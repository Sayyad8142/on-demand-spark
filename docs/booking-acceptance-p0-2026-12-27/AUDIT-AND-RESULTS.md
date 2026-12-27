# Didi Now Worker — Booking acceptance P0 investigation and candidate correction

Date: 27 December 2026. Base: b0b67dfc. Production status: **NOT FIXED/NOT DEPLOYED**. Worker candidate corrected and offline-tested; exact reported incident attribution is blocked on original affected booking/worker/build evidence. No production database writes, real acceptance/rejection, SMS, customer notifications, payments, payouts or publication occurred.

## 1. Executive result

This is not a cosmetic “hide No more” change. The investigation identified and tested genuine acceptance-path defects:

1. Native Accept made multiple serial requests before the action: proactive refresh, Auth-user lookup, worker lookup, offer expiry read, another offer-generation read, then acceptance. The overlay additionally wrapped blocking HTTP in a 12-second coroutine watchdog. This could consume a valid offer's remaining time or label an unknown outcome as timeout. Candidate uses the existing session-aware shared refresh (fresh token needs no refresh), a single JWT/RLS-scoped offer snapshot for both deadline and generation, and bounded individual HTTP operations instead of that ineffective Accept watchdog.
2. A committed assignment with a lost response could be retried against an `accepted` request. Both local preflight and live v2 validator refused that closed request. Candidate recovers ONLY a fresh server-confirmed own active assignment, scoped to the initiating account, without another mutation or repeated success effects. A separately staged Admin correction makes an exact own accepted-request retry idempotent.
3. The native script emits `native:navigate`, but the shared active-booking hook refreshed on `nativeNavigation`, not the current event. Candidate listens to both, preserving the shared channel and cleanup. Both web acceptance paths now emit `bookingAccepted` even for recovered confirmed assignments so an already mounted Home updates.
4. Generic duplicate-key errors were classified as booking loss. Candidate keeps those unknown/server failures retryable; explicit duplicate-offer/taken/expired/closed refusals remain terminal. Native processing text and EN/HI/TE reason-specific messages are added without redesign.
5. Live authoritative acceptance checked other active jobs before acquiring a worker lock. Two independent local PostgreSQL clients accepting different bookings for one worker reproduced two assignments. The inactive Admin delta uses worker → booking → offer locking. Real concurrent after-tests produced exactly one assignment per pair.

These are confirmed defects and reproductions, **not a claimed exact cause of the owner's specific “No more” incident**. The latter wording does not exist in current Accept handlers or the inspected current acceptance RPCs. `Bookings.tsx` has an unrelated history footer “No more bookings”; do not infer the owner saw that footer. A legacy dispatcher has “No more workers available”, but current Accept does not call it. No speculative backend rerouting or removal of expiry/eligibility checks was implemented.

## 2. Live production evidence (read-only)

- `try_accept_booking(p_booking_id)` calls `accept_booking_authoritative` unless the Admin generation-required setting is ON. No `dispatch.offer_generation_required` row was returned by the inspected settings query (function defaults OFF). Direct execution of the internal setting function from the audit role was permission-refused; we did not treat that expected restriction as an app defect.
- `try_accept_booking_v2(p_booking_id,p_booking_request_id,p_offer_generation)` validates exact request ownership, numeric generation, open status and server `clock_timestamp()` expiry before the same authoritative core. Actual mutations derive worker from the verified login.
- Core checks active/not blocked/available, service/community, preferred-worker reservation, already-assigned status and existing active work. No bank or payout gate is added by this candidate.
- RLS SELECT on `booking_requests` restricts worker rows through `workers.user_id=auth.uid()`. Workers SELECT restricts own undeleted linkage. This is why native single-snapshot preflight can use the worker JWT without trusting any supplied worker ID.
- Seven-day observed Accept taps: **13 taps, 12 bookings, 3 workers, version 10.0.11**. At inspection 12 tap records map to that worker's assignment; one maps to another worker. This is limited historical telemetry, not a complete incident count.
- All recorded `stale_offer_action_refused` Accept entries: **2 attempts / 2 bookings / 1 worker**, 22 Dec 04:20:09 UTC and 23 Dec 09:20:08 UTC. Both requests were already `lost` because another worker had won approximately 306 ms and 92 ms earlier. These are correctly refused concurrent losers, not proof of an unexplained acceptance outage.
- Across the seven-day offer ledger, `server_accepted` had 33 events, 33 bookings, 6 workers; some may be manual/other paths. The service is not proven universally broken.
- Device acknowledgement telemetry in the returned versioned records stops on 23 Dec; server sends/acceptance continue later. Missing recent client telemetry prevents establishing the owner's current affected count.
- Worker-reported versions returned: 10.0.11 (13), 10.0.01 (11), 10.0.02 (11), 10.0.05 (4), 7.0.0 (2), 6.0.64 (2), 10.0.07 (2), 10.0.12 (2), 7.0.4/10.0.09/10.0.10/10.0.06 (1 each). These are last reported values, **not installed binary verification** and not affected-version counts.
- Follow-up live reads returned **zero duplicate booking/worker offer groups** and **zero workers with multiple current active bookings**. The isolated same-worker race is a proven latent risk, not a claimed current production duplicate count.
- The deployed scheduled-assignment trigger clears assignment whenever a scheduled row lacks `prealert_sent`, even though it computes minutes until start. No `dispatch_skipped_scheduled` events and no pending scheduled rows with accepted requests were returned. This is a separate contract risk to verify in full-trigger staging; not the proven reported root cause. The candidate does not disable it.
- Published Lovable HTTP request query returned no 4xx records for the inspected 26–27 Dec window. Android calls Supabase directly; absence here says nothing about those RPC requests. Preview runtime log did not supply the specific reported failure. No worker JWT was available/used to replay production actions.

### API evidence

Valid candidate action uses:

```text
POST /rest/v1/rpc/try_accept_booking_v2
Authorization: Bearer <worker session; never included in reports>
{"p_booking_id":"<booking>","p_booking_request_id":"<own exact request>","p_offer_generation":1}
```

Legacy-compatible action stays `try_accept_booking` with only `p_booking_id` when the row has no readable numeric generation. No fallback after a v2 refusal, no worker ID in mutation payload, no signed telemetry ACK token as action authentication.

Captured live validator refusal: `success:false, accepted:false, stale:true, error:"offer-closed"`, current generation 1, own request ID. Stored live evidence identifies the two losing requests; raw failing-phone HTTP response is **NOT AVAILABLE**. Do not label derived function behavior as a captured packet.

Synthetic before: first valid request `success:true,accepted:true`; repeat `success:false,error:offer-closed`. Synthetic after: repeat `success:true,accepted:true,already_accepted:true`, one accepted event and one assignment only. These responses were observed in isolated PostgreSQL.

## 3. Changes

### Worker runtime

- `src/lib/bookingActions.ts`: remove redundant scheduled-date read at Accept; existing own worker/offer/expiry/generation preflight retained; bounded requests; account checks before/after HTTP; one same-v2 token-race retry; own-server-assignment recovery after unknown/closed response; strict true success and contradictory accepted=false refusal.
- `src/lib/acceptOutcome.ts`: unknown duplicate-key SQL error remains retryable, not a guessed loss.
- `src/lib/offerV2.ts`: retain explicit assigned-elsewhere/error codes rather than flattening all stale refusals into generic closure.
- `src/lib/acceptMessage.ts` and EN/HI/TE locale files: reason-specific safe messages; raw server error never translated before decisions.
- `src/hooks/useUnifiedBookingAlerts.ts`, `src/App.tsx`: confirmed/recovered win refreshes Home, no repeated success toast for existing winner.
- `src/hooks/useActiveJob.ts`: current `native:navigate` event refreshes shared active booking in addition to legacy event.
- `OwnOfferPreflight.kt`: one exact authenticated RLS-scoped snapshot, no separate generation read on native Accept; optional read-only recovery verifies Auth user/worker/current assignment.
- `BookingOverlayService.kt`, `BookingAlertActivity.kt`: existing shared fresh-session transport for Accept, snapshot identity/deadline, account-epoch checks, processing text, no premature Accept watchdog, retry indication, explicit native-to-Home navigation after confirmation; recovery never creates work.
- `OfferQueue.kt`: finite 90-second device claim covers bounded request + recovery rather than expiring mid-attempt at 20 seconds. This is NOT an extension of the booking offer or eligibility. Original expiry remains unchanged.
- `OfferAcceptRules.java`, `BookingAcceptText.kt`: display categories and native EN/HI/TE messages.

### Inactive Admin package

`001_ADMIN_REVIEW_ONLY.sql` and captured rollback are **not migrations submitted to production**. They preserve new-work checks while serializing same-worker acceptance and acknowledging existing exact own assignments. Baseline fingerprint gates refuse changed contracts. No table/grant/pricing/policy/OTP/payout changes. Admin must review all competing writers' lock order and run full real-trigger staging before owner-approved execution.

### Tests and evidence

`acceptanceP0.test.ts`, `acceptanceP0Database.test.ts`, native `OwnOfferPreflightTest.kt`, active-booking and unified-alert tests; loopback/native/concurrency runners and result records in this directory. Temporary browser fixture screenshots are synthetic harness evidence, not screenshots from a physical phone or a redesigned Worker screen.

## 4. Before and after checks

| Scenario | Result and scope |
|---|---|
| Immediate instant / scheduled / near-expiry valid offer | 120 mocked real Worker action invocations keep exact payload; valid server offer retained. Scheduled full production trigger certification not performed. |
| 120 isolated database attempts | Instant/scheduled synthetic rows, valid/expired/cancelled/blocked/stale generation expected outcomes passed. |
| Concurrent workers, same booking | Real PostgreSQL independent client pairs: one assignment only. |
| Same worker, different bookings | BEFORE two assignments reproduced; AFTER serialized, one assignment. |
| 62 real concurrent attempts | 31 pairs, one assignment each; idempotent exact winner retry one accepted event. |
| Native one-read preflight | 120 loopback HTTP snapshots plus expired, closed, 401, stale generation tests passed. |
| Multiple taps | Existing device-claim regressions passed; no parallel same-device JS actions. Physical phone cross-surface race NOT RUN. |
| Network loss / lost response | Actual browser network-abort fixture retains offer; retry same exact payload confirms active booking. Own assignment recovery unit/native checks passed. |
| Cancelled / assigned elsewhere | Isolated refusal and own-recovery false checks passed; ambiguous existing core non-pending message remains Admin contract dependency. |
| Reject | Existing focused tests and synthetic browser confirmed Reject passed; production native Reject remains unchanged. |
| Practice / Test Booking | Existing isolated practice/training tests passed; no real booking or live sender was called. |
| Background/foreground/lock-screen | Shared native preflight compiled; synthetic native navigation refresh tested. Physical OS delivery/window/interruption tests NOT RUN. |
| EN/HI/TE | Real-hook browser fixture safe failure/retry/active refresh/Reject passed; native reason strings tested. |
| Force update | Actual update screen/countdown/X/decision/gate files unchanged. No redesign. |

Focused Worker result: **121 tests / 9 suites passed**. Full native: **178 tests / 24 suites passed**, including full Android Kotlin/Java compilation, zero failures/errors. Additional plain JVM subset: **35 passed**. Independent review: **0 critical / 0 high**. Full Worker regression: **2,759 tests / 234 suites passed**, exit 0 (202.68 s). Detailed final evidence is in FINAL-RESULTS.md.

## 5. Safety preservation

772 original source/native/function files fingerprinted; 16 intentionally changed, 756 byte-identical. No `supabase/functions` file changed. Start/End OTP, booking price/commission, earnings, worker scores, bank/payout, availability, FCM send/dispatch and the accepted update screen are not edited. No User App/Admin source change. Cross-project Admin snapshot is read-only. The SMS migration stays OFF and User migration stays on hold.

Web and native clocks still enforce the original absolute offer deadline. Current legacy offer reply lacks server-time correction; phone-clock mismatch physical evidence is not available. Favorite-v1 server-time correction remains OFF pending its own contract; it was not activated to paper over expiry. Never bypass server refusal to make acceptance “look successful”.

## 6. Onset, affected versions/counts and remaining blockers

Exact onset and affected versions are **NOT IDENTIFIABLE** from current evidence. Git history places the separate native read pattern in earlier acceptance/security changes (November/December), but repository dates are not production deployment dates. No finding links this issue to the previous Reject fix. The two known live Accept refusals are valid concurrent losers; they do not establish the owner's critical incident scope.

Required owner evidence: one affected booking/request and worker, installed app version/build, approximate IST time, exact “No more” screenshot/recording and safe original API error if obtainable. Required Admin work: same-worker lock-order certification across all writers, staging with actual triggers, exact cancellation/idempotency contract, explicit shared-server execution approval. Required release: new signed Android APK/Play update for embedded native changes; physical phone checks across supported/oldest binaries. Production remediation remains **NO-GO** until these are cleared. No new APK was generated or distributed by this request.

## 7. Rollback

Worker: restore prior accepted source through normal approved release workflow; do not reset live sessions or relink workers. Server: reviewed `002_ROLLBACK_REVIEW_ONLY.sql` restores captured functions, only after current-definition comparison and explicit owner approval. Never remove the existing bank/no-work-gate, generation/expiry/eligibility safeguards, payout or OTP controls. Do not redeploy unrelated Worker functions. No automatic rollback or migration executes from the app.
