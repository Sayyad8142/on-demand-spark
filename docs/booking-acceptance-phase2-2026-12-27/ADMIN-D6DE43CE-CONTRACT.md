# Worker acceptance incident contract — 27 December 2026

Status: prepared, NOT installed. Coordination snapshot: Worker `on-demand-spark` revision `b0b67dfc`. Snapshot edits cannot change that project or an installed APK.

## Supported requests — preserve names and arguments

Authenticated `POST /rest/v1/rpc/try_accept_booking`:
```json
{"p_booking_id":"<booking UUID>"}
```
Authenticated `POST /rest/v1/rpc/try_accept_booking_v2`:
```json
{"p_booking_id":"<booking UUID>","p_booking_request_id":"<own offer UUID>","p_offer_generation":1}
```
Continue using the existing login and public application key. Never submit a worker ID as authorization. `atomic_accept_booking` keeps its existing two-column result for older supported callers. `accept_booking` and `accept_booking_authoritative` remain internal, not newly available to worker logins.

## Prepared additive responses
```json
{"success":true,"accepted":true,"booking_id":"<UUID>","worker_id":"<UUID>","code":"ACCEPTED","request_id":"<server invocation UUID>","booking_request_id":"<own offer UUID>","offer_generation":1,"server_at":"2026-12-27T06:13:57Z","duration_ms":12.3,"retryable":false}
```
A replay of an active assignment belonging to the same authenticated worker and accepted offer returns `success:true`, `accepted:true`, `already_accepted:true`, `code:ALREADY_ACCEPTED`. It never creates an offer, moves a deadline, or duplicates assignment effects. V2 mismatched generations cannot replay an earlier assignment.

False responses retain `success:false`, `accepted:false`, `error`, with an additive `code`. Codes include `NOT_AUTHENTICATED`, `INVALID_ARGUMENT`, `WORKER_NOT_FOUND`, `BOOKING_NOT_FOUND`, `NOT_OFFERED`, `OFFER_IDENTITY_REQUIRED`, `STALE_GENERATION`, `ALREADY_ASSIGNED`, `BOOKING_CLOSED`, `SCHEDULED_NOT_OPEN`, `OFFER_CLOSED`, `OFFER_EXPIRED`, `APP_UPDATE_REQUIRED`, `WORKER_INACTIVE`, `WORKER_BLOCKED`, `WORKER_UNAVAILABLE`, `WORKER_BUSY`, `SERVICE_MISMATCH`, `COMMUNITY_MISMATCH`, `PREFERRED_WORKER_RESERVED`, `VALIDATION_REFUSED`, `ACCEPTANCE_CLOSED`, `RETRYABLE_DATABASE_ERROR`, `DATABASE_REJECTED`.

Legacy machine errors `already-assigned`, `not-offered`, `offer-closed`, `offer-expired`, `acceptance-closed` remain meaningful to the current native and web classifiers. An uncertain database outcome must say that acceptance could not be confirmed, not that another worker won. Unexpected database failures expose a safe SQLSTATE in Admin evidence, never the raw exception/body to worker responses.

## Worker coordination required

1. Keep the committed offer deadline immutable; do not reset a countdown on reconnect, delivery, or retry.
2. A provider-accepted push is not proof of device presentation. Reject an alert already past its authoritative deadline before drawing a full-screen offer. If a stale queued alert opens, close it without presenting an actionable Accept button.
3. Resolve current own assignment before concluding a retry failed. On `ALREADY_ACCEPTED`, navigate to the assigned booking but do not repeat alarm/success side effects.
4. Prefer additive `code` for explanation, keeping legacy `error` fallback. Show the actual reason rather than a generic “No more.” An `ALREADY_ASSIGNED` response is a normal race loss, not dispatch failure.
5. Record native tap, local preflight decision, server response code/request_id and assignment readback separately. Never upload tokens, bank data, phone numbers or arbitrary provider payloads.
6. Do not retry another worker's offer or a rejected/expired generation. Unknown/network responses may retry the SAME valid request; read own assignment first.
7. Keep scheduled pre-dispatch at the verified existing 10 minutes. Head-up notifications and actionable offers are separate.

Current snapshot reads own offer state before submitting acceptance and may therefore stop locally without an RPC. It has native `NotificationDiagnostics` calls, but production `worker_diagnostic_events` had no rows in the examined 30-day window. It cannot establish whether the reported tap reached the server. The literal “No more” was not found on the inspected acceptance paths; the booking-history page uses “No more bookings.” Obtain the affected worker/booking, signed APK version and recording before linking that wording to one server error.

No APK update is required simply to preserve RPC compatibility with the prepared JSON additions. Whether the delayed-alert/preflight/telemetry defect needs an APK update is NOT established from this read-only snapshot; physical testing of the installed release is required.
