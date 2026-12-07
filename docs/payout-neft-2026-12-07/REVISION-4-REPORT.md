# Worker Payout API revision 4 — Worker App integration (2026-12-07)

Live check (read-only, deployed SQL): `get_my_payout_info_v1` and `get_my_payout_history` include `_payout_item_transfer_fields`
(payout_status, amount, requested/actual/transfer_method, transfer_method_source provider_confirmed|requested|recorded_cash|null,
utr, attempt_count, retry_status, next_retry_at only when retry_scheduled, latest_* fields). `get_my_payout_v2_status` unchanged.
Not verified with a real signed-in worker's response or on a phone.

App changes: per-payout method follows transfer_method_source (RTGS added); retry_scheduled/retry_in_progress refine non-final codes;
confirmed cash → Paid in cash; Next retry time shown only when sent. Payout events handled natively (PayoutSuccessNotifier + PayoutEventRules),
JS refresh only (payoutEvents.ts). Dedupe: one success alert per payout across PAYOUT_SUCCESS/DAILY_SUCCESS/PAYOUT_RECOVERED;
others per payout+event+attempt; stale states after success dropped. Backend title_<lang>/body_<lang> used.

Backend blocker: `_payout_lifecycle_notify` sends both PAYOUT_SUCCESS and PAYOUT_RECOVERED on recovery, and the repository copy of
`send-fcm` sends payout messages with a `notification` block and forwards only booking fields. In background/terminated state Android
shows `notification` messages itself, so the app cannot dedupe them and may not receive payout_id/title_<lang>. Admin fix: send payout
events data-only (forwarding payout_id, attempt_no, title_*/body_*), or stop sending PAYOUT_RECOVERED when PAYOUT_SUCCESS is sent.

Tests: 137 files, 1,395/1,395 passed; production build OK; Java rules compiled with JDK 21 (Kotlin/Gradle/APK and iOS not available).
