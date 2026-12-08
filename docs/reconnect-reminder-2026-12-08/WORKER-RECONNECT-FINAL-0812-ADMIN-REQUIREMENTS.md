# Admin requirements left by WORKER-RECONNECT-FINAL-0812 (Worker 10.0.08 / build 108)

Checked against Admin commit b994be74 (`docs/reconnect-reminder-2026-12-08/admin/`).

1. Set `reconnect_reminder_config.min_app_version = '10.0.08'` at activation. `_app_version_at_least` treats 10.0.07, 10.0.7 and all older names as below it.
2. `workers.app_version` comes from the heartbeat (`worker-heartbeat` writes `app_version`). A worker who installed 10.0.08 but has not sent a heartbeat yet still shows the old version, so they get no reminders. That is safe.
3. Display verdict: the phone shows a reminder only if `report_reconnect_reminder_event(_reminder_id, 'device_received')` answers `{success:true, suppress:false}`. When the reply has no row (`success:false`), or the function is not deployed (404), the phone suppresses the reminder. **Gap:** `suppress` only checks `app_reopened_at` / `expires_at`. Please also return `suppress:true` when `workers.last_verified_app_open_at >= reminder.created_at` or when the worker has an active booking. Before the trigger sets `app_reopened_at`, the phone already applies its own last-open check.
4. Events the phone sends: device_received, overlay_displayed, notification_displayed, button_clicked, expired, failed (→ presentation_failed). These are not sent because the contract does not support them: skipped_booking_offer, skipped_active_job, skipped_start_otp, skipped_closing_otp, suppressed_recent_open, suppressed_server, suppressed_unverified. To track them, add them to the allowed list in `report_reconnect_reminder_event`. They must never change `state` to a displayed value or open a follow-up. Then the app can send them.
5. When a reminder is suppressed, the server still records `device_received` (receipt ≠ display).
