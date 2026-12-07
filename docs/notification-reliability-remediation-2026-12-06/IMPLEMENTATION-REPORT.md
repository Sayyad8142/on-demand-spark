# Worker notification reliability remediation — implementation report (7 Dec 2026)

No production deployment, migration, publication, notification send, dispatch or Admin recovery change was made.

## Already implemented (commit 295861e4, 6 Dec) — verified present, not duplicated
- Same-booking retry: `BOOKING_ALERT_RETRY` and Admin recovery reopening the same request with a later server `timeout_at` are treated as a new presentation generation (request id + server deadline); identical generations stay de-duplicated; deadlines are never extended locally (`OfferQueue.kt`, `fcmOffer.ts`, `bookingAlertCoordinator.ts`, `RepeatBookingQueueTest`).
- Durable ACKs: signed `ack_token` first, one verified-session retry on 401/403/missing/expired token, `skipped/request_not_found` terminal and not counted as delivery, 5xx retried via `AckQueue`/`AckRetryWorker` (`bookingAck.ts`, `fcmAckTracker.ts`, `BackendSync.kt`, `NotificationAckReliabilityTest`).
- Diagnostics: sanitized local `NotificationDiagnostics.kt` (no tokens/OTP/phone) across FCM receive, overlay, alert activity.
- Native/JS coordination: single coordinator; native-presented offers are not re-presented by JS; push repair coordinator account-scoped.
- Background/overlay review: overlay optional, tray notification always posted; no location or full-screen intents.

## Added today
- Notification health guidance: Worker Health now shows actionable steps for battery saver ("Allow unrestricted battery") and recent missed alerts reported by the server ("Refresh booking alerts"), in English, Hindi and Telugu. Display-only; never changes availability.
- Files: `src/lib/workerDiagnostics.ts`, `src/hooks/useWorkerHealth.ts`, `src/components/WorkerHealthBadge.tsx`, `src/i18n/locales/{en,hi,te}.json`, `src/lib/__tests__/workerDiagnostics.test.ts`.

## Tests
- Focused notification suites: 7 files, 92/92 passed.
- Full suite: 133 files, 1,343/1,343 passed; app build OK.
- Android Gradle build and native JVM tests: NOT run — Java/Gradle unavailable in this sandbox.

## Unresolved / needs Admin or owner
- Hosted ACK receiver and sender parity with source unproven; use ADMIN-PANEL-VERIFICATION-PROMPT.md (read-only).
- Admin update metadata still reports latest 10.0.06/106 while source is 10.0.07/107; Play Console must confirm.
- Physical-device matrix (PHYSICAL-DEVICE-MATRIX.md) not executed: no phone.

## Release readiness
Not release-ready: needs Android build + native tests on a machine with Java 21/SDK 36, physical-device matrix, Admin hosted parity confirmation and owner approval.
