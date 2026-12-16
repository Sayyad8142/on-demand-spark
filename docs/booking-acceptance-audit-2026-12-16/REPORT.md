# Worker booking acceptance and diagnostic audit

Audit date: 16 December 2026. Worker baseline: `611efd00`; Admin read-only snapshot: `36ffb72e`.

## Decision and scope

The Worker App already provides substantial offer, response, device-health and activity evidence. It is not yet safe to treat all of that evidence as a complete, tamper-resistant acceptance-rate dataset. Correct classification and provenance are required before release of the new Admin module.

This is the requested **audit-first** deliverable. No application behavior, production rows, functions, policies, dispatch timings, prices, OTP, payments, earnings, availability or storage have been changed. Tests use mocked services and isolated PostgreSQL fixtures. No real booking, FCM send, payment or payout was initiated. Proposed corrections below are not deployed.

Evidence levels:
- **Production verified:** read-only catalog/function/policy/data queries and one invalid-session HTTP probe.
- **Source verified:** current Worker source and the read-only Admin snapshot; not proof of deployed binaries or hosted Edge source.
- **Isolated verified:** test execution; not proof of Android OS delivery.
- **Unknown:** physical-device conditions and authenticated production role checks unavailable here.

## 1. Existing lifecycle and authoritative classification

| Lifecycle point | Existing evidence | Correct interpretation / gap |
|---|---|---|
| Server creates offer | `booking_requests.id`, `worker_id`, `booking_id`, `created_at`, `offered_at`, `timeout_at`; `dispatch_offer_ledger` | Creation/selection is not sending or delivery. No explicit offer-created event in the offer-event trigger. |
| Dispatch round/attempt | `wave_number`, `order_sequence`, `dispatch_route`, `offer_generation`, ledger `attempt_key` | These are different concepts; do not equate order/tier with a dispatch wave. Preserve null/unknown historical values. |
| Notification requested/sent | `push_requested_at`, `push_sent_at`, provider message ID, notification status, server `push_sent` event | Provider send success is not device delivery. First-send fields do not represent every retry. |
| FCM received | Native `onMessageReceived`, JS FCM listener; `push_received` ACK | Observed only when the callback runs. Realtime/poll recovery is not FCM receipt. Server ACK arrival can be later than actual device observation. |
| Offer displayed | Native visible overlay/activity ACK; `markAlertRendered`; `popup_shown` / `worker_seen` | A request to open UI, tray post, or service start is not proof of visibility or human attention. Optional overlay denial is not total notification failure. |
| Accept tapped | Native and web `accept_tapped` | Intent only. Web sends after asynchronous preflight, so this is not exact physical tap time. Missing/expired signed tokens can prevent interaction telemetry while acceptance still works. |
| Accepted | Authoritative acceptance RPC writes `booking_requests.status='accepted'`, `responded_at`, booking assignment and accepted timestamps; server event | Count the server response, never the tap. Assignment uses a locked booking row and refuses an already-assigned booking. |
| Reject tapped | Native and web `reject_tapped` | Intent only, may precede session/expiry checks. Never count an unconfirmed tap as rejection. |
| Manually rejected | `reject_booking_offer` / v2, own worker from session; requires `success` and `confirmed`; server rejected status/event | Existing app does not turn a network error into confirmed rejection. Direct legacy table-write surface and origin provenance still need tightening. |
| No response / expiry | Server `timed_out`, deadline and separately observed presentation | Not manual rejection. Current event trigger misses `timed_out` entirely. Missing visibility means unverified expiry, not deliberate ignoring. |
| Withdrawn / assigned elsewhere | `lost`, booking assignee, cancellation/assignment timestamps; native and JS cleanup | `responded_at` on `lost` is server closure time, not a worker response. A push is an unverified cleanup hint. `cancelled` request event missing. |
| Started | Existing booking `started_at`, flag/status and server Start OTP flow | Use server evidence; do not create a client-authorized start. Not currently a dedicated offer-event type. |
| Completed | Booking completed status/time and existing history | Independent of offer outcome. Reassignment means current worker alone cannot always reconstruct original acceptance. No new completion/payout action needed. |
| Cancelled | Existing booking cancellation fields/history | Cancellation before opportunity end excludes the opportunity; cancellation after a confirmed acceptance must not erase the accepted response. Keep existing cancellation rules. |

### Current data snapshot

The read-only snapshot contained **5,227 requests**: accepted 635; rejected 396; timed_out 489; lost 2,175; not_delivered 570; unreachable 885; expired_unsent 71; failed 6. All eight groups had `responded_at` populated on every row. Consequently, that column alone is **not evidence of a manual worker response**.

Wave known: 4,685 / 5,227 requests. Every retained request had generation 1 at this snapshot; that does not prove retries never happened, because generation/history adoption is recent and mutable rows may have been reused.

Offer events: **13,508**, of which **12,672 have unknown generation** and **zero have `client_event_at`**. Every one of the 489 retained `timed_out` requests lacked `server_expired` in the event table. This is a confirmed trigger mapping defect, not a delivery diagnosis.

Historical events and current request counts differ because they are different datasets with different lifetimes; do not reconcile by inventing events or modifying worker scores.

## 2. Confirmed gaps and incorrect assumptions

### A. Timeout and cancellation event coverage — confirmed production defect

`log_booking_offer_server_events()` maps `timeout` and `expired`, while the current constraint admits `timed_out` instead. It maps `expired_unsent` to `server_expired`, and omits `cancelled`, `failed`, and `delivery_failed`. Proposed correction: add exact current-status mappings and separate no-response, technical exclusion and withdrawal. Preserve legacy aliases for historical reads. Logging must remain exception-contained and never block dispatch.

### B. Receipt inferred from display or acceptance — confirmed production semantics

`record_offer_ack()` stamps `push_delivered_at` even for popup/seen ACKs. `on_booking_request_ack_transition()` backfills device received/opened timestamps on acceptance. The latter has an obsolete `status='timeout'` branch too, but also changes push health: it must not be changed casually in an analytics fix.

At the snapshot, **286 accepted requests** had device-received time without a push-received timestamp; **275** had device-opened time without popup/seen timestamps. These counts show incomplete/distinct provenance; they do not prove a particular channel failed. Popup from Realtime/poll can reach the worker without FCM.

Proposal: the Admin report should distinguish explicit `push_received` events from inferred engagement. Do not silently reinterpret legacy timestamp names, alter health/ranking behavior, or backfill fabricated physical delivery.

### C. Observation time and generation attribution — confirmed source/data gap

Worker `bookingAck.ts` and native `BackendSync.sendAckHttp` do not send persisted `client_event_at` or explicit numeric generation. ACK queues dedupe by request/deadline or token expiry locally, but timeout is not sent as generation proof. Signed tokens may carry generation; otherwise recent records are assigned `legacy_current`. Delayed legacy observations must not become proof that a newer offer was shown.

Admin source has generation-aware handler/RPC support. The Worker repository's `ack-booking-delivery/index.ts` is an obsolete, monolithic body-worker-ID implementation with the old two-column conflict target, incompatible with the live three-column event key. **Do not deploy this Worker copy.** The invalid-session production probe returned 403 `worker_unresolved`; it did not write anything and does not establish the full deployed authorization contract. Hosted secure source/version must be captured and compared before any replacement.

Proposal: after backend contract review, retain one secure receiver implementation; add optional captured observation time, exact request and verified generation to bounded queues. Keep server receive time separately authoritative; validate client times, never authorize responses from them. Preserve legacy unknown attribution instead of relabelling history.

### D. Statistics tampering surfaces — confirmed policy/source gaps; real exploit not attempted

Authenticated workers have UPDATE on their own `booking_requests`. `_guard_worker_offer_write()` protects IDs/deadlines/round fields and most status transitions, but does not protect display/receipt timestamps or `responded_at`; with legacy mode it allows pending→rejected before expiry. Isolated fixtures reproduce fabricated own-row display evidence passing this guard. Thus ownership alone does not make acceptance-statistic inputs trustworthy.

`worker_missed_booking_diagnostics` policy accepts an owned worker **OR** `user_id=auth.uid()`. An isolated fixture inserts another worker ID with the caller's own user ID. The hardened Edge function derives worker identity correctly, but does not check that supplied booking/request IDs belong together and to that worker. Direct table insertion bypasses that handler.

Proposal: dedicated verified receiver owns diagnostic writes; restrict direct writes after checking legacy callers. Validate exact request↔booking↔worker relationships; record only authorized own-offer incidents. Record response origin from server RPCs, distinguish legacy uncertain rejection, and never let self-reported technical failure override an accepted/rejected authoritative outcome or automatically remove a denominator item.

### E. Activity and diagnostics can be stale or mislabelled — source verified

- Worker client app-version sync writes `last_app_opened_at` using device time.
- Admin heartbeat snapshot writes `last_app_opened_at` for any supplied app state, including background. This is not proof of an actual foreground opening; hosted version not verified.
- Worker heartbeat permission lives in nested `device_info`; Admin source reads top-level permission fields as well. Consumers must normalize both without overwriting known status with unknown.
- `workerDiagnostics.networkState` turns browser `onLine=false` into `no_internet`; that is a connectivity hint, not confirmed Internet reachability. `sent_not_confirmed` becomes a notification-problem flag, which must remain suspected rather than confirmed failure.
- Poll fallback comments claim FCM/Realtime failure if first observed after 45 seconds. That is a recovery observation, not proof of why earlier presentation was absent.
- Native `NotificationDiagnostics` is sanitized **local WorkerLog**, not an Admin upload. Its detailed stages are not all available server-side.
- `diagnosticsSync.ts` has server sync disabled; network-lost/restored events recorded by Worker Health remain in a bounded local queue, not in the Admin dataset. Optional `AuthBridge.getDeviceContext` calls have no matching method in the current native bridge; that path must remain unknown. Native BackendSync independently collects supported device context.
- Missed-report local/server dedupe and native watchdog use booking identity, not full generation, so incidents from later rounds can be merged. Watchdog absence of successful presentation ACK can also reflect an ACK upload failure.

These are proposed diagnostic-label/provenance corrections only; no new polling/background service or mandatory worker step is needed.

## 3. Notification health and battery audit

Source-reviewed chain: native FCM pending-token storage → `useFCMTokenSync` / `pushToken` → worker token row; refresh on open, resume, reconnect and 30-minute self-heal; authenticated heartbeat open/login/resume plus 30-minute JS interval; unique network-constrained native WorkManager heartbeat every 15 minutes, subject to Android/OEM deferral. Existing backup polls: 10 seconds online/foreground, 30 seconds online/background-alive. Visible native offer checks have their own short polling; do not add parallel pollers.

`BookingNotifications` creates the high-importance `booking_alerts` channel, loud ringtone and vibration, honors existing channel choices, uses a booking-scoped notification/tap target, checks global notification permission, and refuses expired offers. Existing `OverlayPlugin` channel checks distinguish missing, blocked and silent channels; Worker Health rechecks them on resume and a 60-second UI interval. Reuse those checks rather than introducing a competing channel inspector. Their status is not yet part of a complete Admin incident timeline. Global permission/channel configuration does not prove DND permits sound or audio actually played; audible playback remains unknown without real device evidence.

Foreground FCM/Realtime/poll converge on one coordinator. Native tray/overlay/activity paths work without relying solely on WebView callbacks, but only if the OS invokes them. Force-stop, killed-process delivery, Doze/OEM restrictions, locked-screen behavior and sound require physical-device checks. Never label app killed/phone off from missing ACK.

Current native queue uses request + deadline identity and replaces a later server-deadline generation; exact/older duplicates do not create another opportunity. Missing expiry is recovered from an own-worker server read, not a fresh local 60-second window. Native Accept/Reject perform authenticated RPCs directly with preflight/claim/deadline checks; BackendSync handles telemetry. Preserve these response paths unchanged.

## 4. Activity and availability contract

All 51 non-deleted workers had last heartbeat, app version, device info and both permission fields populated. Only **7** had `last_verified_app_open_at`; **45** had availability-change time. There are **357** saved weekday rows with `updated_at` and **83,570** status-history rows. Populated does not mean fresh, accurate, or an authenticated foreground visit.

| Admin field | Preferred evidence / display rule |
|---|---|
| Last successful app activity | Server-confirmed foreground/open event; display background contact separately. Never substitute a client clock as verified server activity. |
| Last authenticated session activity | Timestamp of an actually verified session request, not login token existence or a signed offer ACK. Dedicated timestamp/provenance may be needed; current heartbeat alone cannot prove every caller path. |
| Availability | Current server saved state, source/change time and snapshot as-of; not proof that the phone is presently reachable. |
| Selected slots | Existing Monday-first `worker_availability`, `updated_at`; this is the current schedule, not historical supply. Existing editor remains unchanged. |
| Last receipt | Explicit observed FCM event, channel and server receipt time; display unknown when absent, inferred engagement separately. |
| Last acceptance/completion | Authoritative retained response/history and booking server timestamps; distinguish historical original worker from current assignee. |
| App version/build | Installed-version helper/native package version with observed/received time; older clients may provide version without build. |
| Notification/token status | Last known permission/channel/token-registration state plus observation time; successful token storage is not successful delivery. |

Keep the existing 45-minute stale / six-hour unreachable-unknown diagnostic bounds; do not turn availability OFF or change eligibility. Slot edits have current-row timestamps but no immutable slot revision history; if historical selected slots are required, a compact server-side change-only history is proposed, not continuous tracking.

## 5. Shared Admin methodology and compatibility

The new Admin `/worker-acceptance-rate` module is present in snapshot `36ffb72e` with prepared SQL, but its public performance RPCs are absent in the queried production catalog. The existing `/workers-performance` module remains separate and uses a different denominator. They must not display interchangeable percentages. This chat can read the Admin snapshot but cannot write or release that project; the report is the consolidated integration handoff.

Reuse the Admin proposal: **one opportunity per worker + booking**; show request/generation/round attempts separately. Duplicate pushes/reoffers must not inflate denominator. Use authoritative accepted/manual rejected plus verified sufficiently exposed no-response opportunities. Exclude early cancellation, withdrawal, assigned elsewhere, manual assignment without a worker response and technical/unverified expiry; preserve accepted evidence after later cancellation/reassignment. Zero valid denominator is N/A.

The Admin package's 15-second exposure, sample size 10, performance bands, 07:00–19:00 report window and 50% review thresholds are **proposed reporting defaults**, not approved dispatch or disciplinary rules. Review exact boundary behavior before release; use generation-correct evidence rather than simply minimum timestamps over mutable retry rows. Never use client failure claims alone as authoritative exclusions. Unknown assignment/withdrawal timing gets conservative exclusion, not worker blame.

`cleanup_old_booking_requests()` deletes non-pending requests and offer-ledger data after 90 days. Never/lifetime means no **retained** evidence, not no event ever. Do not extend retention or change cleanup during this fix without a scoped retention decision.

Older Android/iOS versions must continue using existing acceptance/rejection endpoints. Additive optional telemetry fields and Admin analytics RPCs can launch before native updates. Do not enable `offer_generation_required`, remove legacy endpoints or tighten direct-write grants until installed callers and supported minimum versions are verified. New JS/native observation/queue/channel diagnostics require a new signed Worker build; the Admin module alone does not. User App needs no change for this reporting contract unless shared table restrictions are later proposed.

## 6. Proposed implementation and database requirements

1. Agree the shared classification and evidence model with the actual Admin module; no competing analytics engine and no worker-facing rejection questionnaire.
2. Capture hosted ACK/heartbeat versions and backups; reconcile secure Admin receiver vs obsolete Worker source. Verify signed-token and session paths, exact ownership, mismatch 403, expiry 401, skipped 200, and bounded retry behavior before release.
3. Stage exact-status event mapping fix and provenance-safe server aggregation. Reuse existing request/event/ledger/booking records and the live generation-aware unique key; don't create a second offer table. Add offer-created, withdrawal/technical and lifecycle evidence only where absent and server-authorized.
4. Stage diagnostic ownership and write-permission tightening with old-client compatibility inventory; server response origin cannot be supplied by workers. No production restrictions until compatibility is proven.
5. Add optional capture-time/generation to JS/native queue entries; send once per observed stage and preserve original time on retry. A small metadata allowlist, size bounds and time plausibility limits prevent unnecessary personal data. Never send FCM tokens/session secrets in analytics.
6. Read-only Admin summary/detail uses pagination/server calculations and role-gated RPCs; no cross-worker reads or internal follow-up notes to Worker clients. Show as-of/stale/unknown labels and independent technical evidence.
7. Run fixture and sanitized staging role tests, then physical-device scenarios; deploy only after this report and production approval. No response deadlines/rounds/health penalties or financial code changes.

Potential changes are narrow: existing trigger mapping, diagnostic handler/RLS, additive telemetry metadata and Admin readers. No new cron, continuous GPS, movement tracking or background service. Inferred legacy evidence stays preserved and labelled; never rewrite historical records or recalculate scores.

## 7. Verification and scenario coverage

Results are recorded in `TEST-RESULTS.md` after execution. New `bookingTrackingAudit.test.ts` is explicitly an **audit reproduction**, not a fix: it uses captured live trigger definitions and synthetic policy fixtures to expose missing timeout/cancellation events, expired-unsent mapping, own display-timestamp fabrication and cross-worker diagnostic attribution. Passing reproduction tests mean the defects are demonstrated, not resolved.

| Requested scenario | Available verification / remaining check |
|---|---|
| Accepted / manual rejected | Worker mocked RPC response/session/deadline tests; live function definitions. Authenticated end-to-end production action not performed. |
| Ignored until expiry | Admin isolated classification tests and captured-trigger reproduction; no-response requires genuine display exposure. |
| Duplicate / multiple rounds | Worker generation/coordinator/replay tests; Admin canonical duplicate tests. Native OS round behavior needs device check. |
| Another worker wins / withdrawn | Isolated Admin exclusions, Worker cleanup/deadline tests, live authoritative loser update. |
| Offline / network interruption | Mocked retry/ACK queue/connectivity tests; must not convert to manual rejection. |
| Disabled notifications / invalid token | Diagnostic/setup fixture tests; actual OEM/channel/token send failure needs sanitized device testing. |
| Foreground / background / closed | Source and mock presentation checks; real background/killed/force-stopped sound/delivery **not certified**. |
| Slot change | Worker availability tests and current server timestamp trigger; immutable historical slot revisions not implemented. |
| Booking completed | Existing completion/OTP regression tests, no live completion action. |
| Older version | Legacy ACK/response fixture coverage; actual installed Android/iOS package matrix still required. |
| Worker/customer/Admin/anonymous | Isolated Admin role tests; live invalid-session ACK refused. Legitimate authenticated production Admin/worker sessions unavailable. |

## 8. Rollback and release gates

Before deployment, capture exact current function bodies, policies, grants, indexes and Edge build versions in a private recovery package; fingerprint protected dispatch/OTP/financial functions. Capture data counts without tokens, phone numbers or private notes. Validate targeted rollback on sanitized staging.

Deploy independent telemetry/classifier corrections first, verify immediately, and roll back on incompatible permissions, malformed RPC response, duplicate opportunity inflation, latency or any booking response regression. Restore only changed function/policy/Edge definitions and the prior Admin/Worker release as appropriate; preserve all new/historical event records. No database-wide restore, no score corrections, no disabling existing acceptance endpoints. Schema rollback should leave additive evidence intact if older readers tolerate it.

Remaining gates: shared Admin methodology/defaults review; hosted ACK/heartbeat source confirmation; authenticated role/ownership tests; legacy installed-client permission inventory; signed Worker build for new observations; physical Android/iOS testing. No production deployment is authorized by this audit request. The source remains unchanged for booking operations.