# Admin Panel prompt — Inactivity reminder & FCM keepalive (WORKER-INACTIVITY-FIX-0812)

Implement in the Admin/Didi Now Dashboard project and the shared Supabase backend. Do not change booking dispatch, ranking, availability, pricing, payouts, OTP or booking acceptance. Reminders must never create penalties, missed-booking records or booking ACK failures. Take and verify a database backup first. Keep the feature disabled until the owner approves.

## 1. Database (apply as written, in order)
1. `001_reconnect_reminder_lifecycle.sql` — lifecycle tables `worker_reconnect_reminders` + `worker_reconnect_reminder_events`, config row `reconnect_reminder_config` (enabled=false, rollout_at=null), expanded `worker_reconnect_followups` (reasons, `required_action`, `occurrences`, `last_seen_at`), and functions:
   - `reconnect_reminder_candidates(_now)` (service_role) → `(worker_id, action 'send_reminder'|'admin_followup', reason)`.
   - `reserve_reconnect_reminder(_worker, _token_fingerprint)` (service_role) → reminder uuid or null. Row-locks the worker and stamps `last_reconnect_reminder_at` (72h cooldown even if the send fails).
   - `mark_reconnect_reminder(_id, _event, _class, _code, _message_name)` (service_role) — events: attempted, fcm_accepted, failed, expired, admin_followup_required.
   - `report_reconnect_reminder_event(_reminder_id, _event)` (authenticated; identity = `_my_worker_id()`) — events: device_received, overlay_displayed, notification_displayed, button_clicked, remind_later, expired.
   - Trigger `trg_reconnect_after_open` derives app_reopened (verified open), token_synchronized (token re-registered after reopen) and connectivity_verified (a later device receipt), and auto-resolves token follow-ups.
   - View `admin_reconnect_scheduler_health` (service_role).
   Rollback: `001_rollback.sql` (never touches `last_verified_app_open_at`).
2. Deploy two functions (Admin-owned): `run-reconnect-reminders` from `sender/index.ts` + `sender/rules.ts`, and the corrected `fcm-keepalive` from `fcm-keepalive/index.ts` (adds `x-didi-maintenance-key` check). Both require secret `DIDI_MAINTENANCE_INTERNAL_KEY` (exists) and vault `didi_maintenance_internal_key` (exists). Sender also uses `FIREBASE_SERVICE_ACCOUNT_KEY` (exists).
3. `002_keepalive_and_reminder_jobs.sql` — replaces the broken job 28 (`YOUR_PROJECT_REF` → "Couldn't resolve host name" every 30 min, verified 7 Dec) and adds `run-reconnect-reminders` hourly 10:00–17:00 IST (8 runs/day).

## 2. Contracts
FCM data-only message (no `notification` block), android priority HIGH, ttl 10800s, collapse_key `reconnect_reminder`:
```json
{"type":"RECONNECT_REMINDER","worker_id":"<uuid>","reminder_id":"<uuid>","sent_at":"<ISO>","expires_at":"<ISO, sent_at+3h>"}
```
The app rejects other-account, malformed, expired, >6h-old and >5-min-future messages; shows once per reminder_id; yields to live offers, accept-in-flight and Start OTP alarms.

Token errors: UNREGISTERED/NOT_FOUND = permanent (follow-up + mark invalid only if `workers.fcm_token` still equals the sent token); INVALID_ARGUMENT counts as a token error only when the message names the registration token; SENDER_ID_MISMATCH = follow-up `sender_mismatch`, token not deleted; everything else transient (no retry within the 72h cooldown). Apply the same classification in the shared `send-fcm` so malformed messages stop invalidating good tokens.

FCM accepted ≠ delivered. Reachability = `device_received` / `last_notification_received_at` only.

## 3. Admin Panel screens
- "Stay Connected reminders": config (enabled, rollout_at, max_per_run, cohort_days) with audit; per-worker lifecycle timeline; per-worker pause using existing `admin_set_reconnect_pause`.
- "Reconnect follow-ups": open rows with reason, `required_action`, occurrences, last seen; resolve button.
- Scheduler health card from `admin_reconnect_scheduler_health` (shows HTTP errors, not SQL success).

## 4. Verification before activation
Manual authorized call to each function (expect 401 without key, 200 with key); `net._http_response` shows 2xx for the keepalive job; one authorized test phone receives the reminder overlay and the notification fallback; lifecycle rows advance to connectivity_verified. Then owner sets `enabled=true, rollout_at=now()`; first reminders start 72h later, spread over 3 days, max 20 per run.
