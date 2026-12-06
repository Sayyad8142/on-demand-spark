# Admin Panel verification prompt — WORKER-NOTIFICATION-REMEDIATION-0612

Perform a **read-only compatibility verification** for the Worker App notification remediation. Do not deploy, migrate, send notifications, change dispatch recovery, enable mandatory update, or alter production settings.

## Verified Worker-side needs

The Worker source now supports:

- `BOOKING_ALERT` and `BOOKING_ALERT_RETRY`.
- `expires_at`, `offer_expires_at`, `offerExpiresAt`, and `timeout_at` as absolute server deadlines.
- Automatic recovery reopening the same `booking_requests.id` with a later `timeout_at`; request ID plus server deadline is the local presentation generation.
- Signed `ack_token` first, then one verified-session retry for delivery events with neither `ack_token` nor `worker_id` in the fallback body.
- Terminal treatment of HTTP 200 `{ skipped: true }` / `request_not_found`; this is not delivery evidence.

## Read-only checks

1. Compare the deployed `send-fcm`, `dispatch-pending-bookings`, `dispatch-no-ack-fallback`, and `ack-booking-delivery` source and imported modules with the Admin repository snapshot at commit `1a9f2039`. Report any hosted/source difference; repository source alone does not prove hosted behavior.
2. Confirm the ordinary sender emits data-only booking alerts with `booking_id`, `booking_request_id`, `offer_expires_at`, and a newly minted offer-bound `ack_token` after recovery changes `timeout_at`.
3. Confirm same-offer fallback uses `type=BOOKING_ALERT_RETRY` and does not extend the existing server deadline.
4. Confirm the hosted ACK receiver accepts `push_received`, `popup_shown`, `worker_seen`, interaction/failure events, signed tokens, and verified Supabase sessions. Confirm a token rejection is 401/403 so the Worker can perform its single tokenless/session fallback.
5. Confirm ACK responses distinguish recorded/idempotent success from `skipped/request_not_found` and transient 5xx failures.
6. Check Play Console directly for the current production version name and version code. Public store mirrors indicate 10.0.07, and Worker source uses build 107, but public listings do not prove the build number.
7. The live `get_app_update_decision('worker','android',107,'10.0.07')` response still reports `latest_version=10.0.06`, `latest_build=106`, `min_build=106`, and `decision=none`. If Play Console confirms 107 is current, prepare a separate metadata-only correction for owner approval. Keep mandatory update OFF.

## Do not change

- The deployed automatic unacknowledged-offer recovery algorithm or its SQL.
- Dispatch order, ranking, eligibility, availability, pricing, payouts, OTP, or acceptance RPCs.
- ACK authentication requirements or RLS.
- CORS unless a separate browser caller actually needs `x-ack-token`; Worker callers use the body field.

Return a source-parity and Play Console verification report only. Any hosted correction requires a new explicit approval with exact files, migration/deployment scope, rollback and test evidence.
