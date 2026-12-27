# Didi Now Worker — P0 acceptance Phase 2 readiness

Status: isolated test candidate; production release NOT APPROVED. Continues Worker 54ad7b6d; consolidated Admin d6de43ce reviewed read-only. The exact original “No more” incident remains untraced; confirmed defects were corrected without waiting for attribution.

## Confirmed corrections and scope

The previous Worker candidate already supplied bounded acceptance, single-flight native/web claims, fresh same-account JWTs, original-expiry rechecks, unknown-result recovery and Home synchronization. Phase 2 does not restart or redesign that work.

The valid web Accept path had one unnecessary Worker lookup before its exact own-offer read. It now reads the own offer directly using JWT-verified SELECT RLS. Worker resolution occurs only during server-assignment recovery. Session checks, exact request/generation, original expiry and backend eligibility remain authoritative.

Native FCM missing-deadline recovery could fail and still post a generic “New Booking” notice. Failed recovery now cancels its offer notice instead of announcing a new actionable offer. Undated/expired overlays remain non-actionable, queue/reconnect/retry retain the server deadline, duplicate delivery stays deduped, and the native timer no longer clips an authorized longer deadline to ten minutes. No independent 30/60-second window was introduced.

Web, native activity and native overlay now prefer recognized additive Admin codes over misleading legacy text. Temporary/unknown database outcomes remain recoverable; confirmed own assignment is success without another mutation. Deep-link Accept receives the same processing/error feedback. English/Hindi/Telugu text covers processing, confirmed success, expired, race loss, cancellation, connection and unknown outcomes.

## Admin contract and production limits

Supported APIs/arguments are unchanged: try_accept_booking(p_booking_id) and try_accept_booking_v2(p_booking_id,p_booking_request_id,p_offer_generation). The live authenticated execute privileges for both Accept and both Reject APIs were confirmed read-only. Own-offer SELECT RLS was confirmed. No new permission/configuration is required by this Worker correction.

Admin package remains prepared, not installed. Fresh read-only function fingerprints match the captured baseline for canonical acceptance, V2 and offer validation; the staged corrections are not those inspected live definitions. Do not independently install Worker SQL or stack two competing packages. Consolidated lock ordering, full restored triggers, live source/ACL checks and separately approved production application remain Admin-owned. This Worker report does not certify the Admin candidate's full production chain.

Admin's frozen audit records 18 after-expiry popup timestamps across 16 bookings/seven workers, including about 28 minutes late. These are reported device timestamps, not independent proof of network delay or a human tap. They do not establish the exact “No more” incident. No new live tests or bookings were created here.

## APK and update safety

Package app.didisnow.worker, numeric version 10.0.16, build 116, min SDK 24/target SDK 36. Test filename/debug signing identify it as a test, without breaking existing numeric version parsers. Live app-update configuration read this turn: Worker Android 10.0.11 / 111, minimum 111. Prior prepared debug APK: 115. Highest Play track/draft upload is NOT VERIFIED; 116 is a test candidate, not a certified Play release number.

Existing approved production signing credentials are absent. A debug certificate cannot be claimed compatible with a Play-installed release. Do not uninstall an existing worker app to install the test APK: that may erase sessions. Production in-place update requires the exact existing app-signing certificate (or Play-managed signing path), current Play maximum confirmation, then physical session/refresh acceptance. Worker Auth/session storage was not changed, but session retention through an actual upgrade is NOT RUN.

## Preserved functionality

The original update screen, three-second countdown/X, session dismissal and alert priority remain byte-identical. Cancellation alert, pricing/commission, earnings, score, payouts, bank details, Start/End OTP, availability and scheduled dispatch are unchanged. Reject/practice remain on existing paths. No production SQL, edge deployment, SMS/FCM/customer notification, payment, payout, beneficiary or publication occurred.

## Physical checklist and release gates

ADB reports no connected device. Foreground/background/lock-screen/screen-off acceptance and notification delivery, slow/offline/reconnect, near-expiry taps, multi-taps, duplicate/delayed FCM, simultaneous workers, cancellation, scheduled acceptance, Home/history refresh, Reject, practice and force-update behavior are all physical NOT RUN. The attached checklist gives isolated procedures and records safe identifiers/timestamps; never tokens, OTPs or customer data.

Use dedicated authorized test workers and phones in an isolated notification/payment-disabled environment. Current APK points to production; do not test with real booking completion, bank edits, beneficiaries or payouts. Separately approve any actual FCM/SMS test. Full restored Admin trigger rehearsal and a production-signed APK/physical upgrade are release gates, not grounds to claim this incident fixed in production.

## Verification

Final automated counts, build/signature checksum and source integrity are appended only after completion. The first full run found stale 112/10.0.12 assertions, a processing-toast expectation, an obsolete preflight assertion and a real numeric-version parser incompatibility from a debug suffix. The numeric 10.0.16 version preserves existing parsing; obsolete assertions were updated without changing booking/authentication or reminder logic. The corrected focused run passed 84 tests in eight files. Browser checks exercised actual Worker hooks with synthetic intercepted requests in EN/HI/TE: unknown network response retained offer, exact retry confirmed own assignment, Home refreshed, native navigation refreshed, Reject confirmed. Separate browser checks verified three-second disabled X then enabled dismissal and fresh reopen countdown. Screenshots are synthetic browser harnesses, not physical Android screenshots.

Before/after: valid web path removes one sequential Worker read; missing-expiry native failure no longer posts a “New Booking” notice; conflicting additive retry code no longer inherits a race-loss legacy error; authorized long timer is no longer clipped. Existing candidate offline tests reproduced before-two-assignment vs after-one-assignment and exact-retry idempotency; this is isolated evidence, not deployed SQL.

Final Worker regressions: **235 suites / 2,770 tests passed** (193.92 seconds). Focused checks: 49 initial and 84 corrected tests passed. Independent review: zero critical/high findings. Final Android assembleDebug and testDebugUnitTest passed: **181 native tests / 24 suites**, zero failures/skips. APK verification passed: 822 authored source files (excluding regenerated assets), 116 packaged web files, v2 signature, package app.didisnow.worker, 10.0.16/build 116, min SDK 24/target 36.

Physical clock/OEM limitation: legacy absolute deadlines use device wall time; deliberate clock-skew and OEM-killed/force-stopped delivery are NOT VERIFIED. Do not extrapolate offline rule tests into delivery guarantees.

## Final APK identity

Source revision: `ad3ed79de9b69b6868a567b21703e663dec1c7a0`. APK size: 56731301 bytes. SHA-256: `2de2e9f69ae82de2d4dfb455c9a7fc488acbe003da36502ad202c2e6419ab4b6`. Signing certificate SHA-256: `5e8ec747f76f56eb75972233f309a29cdfb7bdeec323122e4df2e10803da557b` (new Android Debug certificate, NOT production or prior-debug upgrade compatible). Filename: Didi-Now-Partner-10.0.16-116-Acceptance-TEST-DEBUG.apk. Do not install over an existing production app or uninstall a worker app to force installation.

Readiness: ready for owner-approved isolated physical testing; **production release remains NO-GO** pending existing-key signing, Play maximum confirmation, full Admin-trigger rehearsal, dedicated physical Android tests and separate production approval. Nothing was deployed/published or changed in production.
