# Worker App — Final Notification Compatibility Fix (7 Dec 2026)

Base: `cccb2aa9`. Admin backend, dispatch recovery, ACK token lifetime, RLS, ranking, availability, pricing, payouts and OTP: untouched.

## Changes
- `src/lib/bookingAck.ts`: session fallback only on HTTP 401 (`invalid_or_expired_ack_token`); 403 identity answers are final. Fallback body = primary body minus `ack_token` (`sessionFallbackBody`), so booking id, request id, event type and app fields are identical. Durable queue now caps each observation at 6 sends (`MAX_PENDING_ACK_ATTEMPTS`).
- `src/lib/bookingActions.ts`: Reject from an already-expired notification is refused locally (`offer-expired`, offerGone) and never reaches `reject_booking_offer`. Accept already used min(tapped deadline, server deadline).
- `android/.../BackendSync.kt`, `BackgroundAuthRules.kt`: same 401-only fallback; token-less forced refresh only on 401.
- `scripts/session-rules-check/SessionRulesCheck.kt`: 403-is-final check.
- Tests: new `src/lib/__tests__/ackCompatibility0712.test.ts`; updated `ackSessionFallback.test.ts`, `bookingActionsAuth.test.ts`.

## Unchanged, already compliant
- 200 `skipped`/`request_not_found` = terminal, never cached as delivered (JS + native `skippedAckBody`).
- 408/429/5xx/network = retry (JS durable queue; native AckQueue + AckRetryWorker capped 3 token / 5 session).
- ACK dedupe key = request id + server deadline, so the reopened offer (same request id, new expiry, new token) is a separate ACK and popup generation; exact duplicates suppressed (`offerReplay`, AckQueue `offer_deadline`).
- Expiry is never extended locally (min of tapped and server deadline).

## Backend compatibility blockers (Admin)
1. `try_accept_booking(p_booking_id)` and `reject_booking_offer(p_booking_id)` carry no request id/offer generation. Stale-action protection is client-side only (tapped deadline check). Server-side guarantee needs an optional `p_request_id` + `p_offer_expires_at` (or token) check.
2. Same request id is reused for the retry with no generation field. The receiver keys ACK events on `booking_request_id + event_type` (unique), so a delayed original ACK and the retry's ACK collapse into one row: the server cannot tell which notification was received. The app keeps them apart and sends the retry's own token, but the server needs a generation (e.g. token `exp` or an `offer_generation`) in the unique key.
3. The contract has no client event-timestamp field; `occurred_at` is server receive time. A delayed replay records the replay time. Add an optional `client_event_at` if exact timing is needed.

## Not verified here
Android compile/unit tests (no Java/Android SDK in sandbox), physical-device tests, hosted receiver behaviour.

## Verdict: NO-GO for release until Android build + device tests pass, Admin confirms blockers 1–2, and owner approves.
