# Didi Now Partner 10.0.16 (116) — TEST ONLY

Base: Worker 54ad7b6d. Admin compatibility: d6de43ce. Not published; no production force update.

- Keep the corrected native/web single-flight Accept, same-endpoint JWT race retry, processing indicator, server-confirmed success and verified own-assignment recovery.
- Remove the extra Worker lookup before valid web acceptance; retain exact own-offer read under verified-login RLS. Only assignment recovery performs the worker lookup.
- Prefer recognized additive Admin refusal codes on web, Android activity and overlay while retaining legacy errors. Unknown database outcomes remain retryable rather than wrongly shown as assigned elsewhere.
- Prevent missing-expiry FCM recovery failures from posting a new actionable-style booking notification. Missing deadlines remain non-actionable; valid offers recover from own server state.
- Preserve original server deadlines across queueing, duplicate delivery, retry, resume and reconnect; native countdown no longer truncates an authorized deadline to ten minutes. No independent 30/60-second window.
- Add English/Hindi/Telugu processing, confirmation, connection and unknown-result text; deep-link Accept also shows processing and accurate failure feedback.
- Keep original update UI and three-second countdown/X/session dismissal/booking priority byte-identical. Keep cancellation UI, practice, Reject, availability, pricing, earnings, scores, payouts, bank details and Start/End OTP behavior unchanged.
- Numeric versionName 10.0.16 preserves existing version-parser compatibility; filename and debug signing identify this as a test APK. Build 116 exceeds configured release 111 and prior prepared debug 115, not independently verified Play history.

No production SQL, edge deployment, app publication, payment, payout, beneficiary or customer notification was triggered. Existing production-signature update and physical phone acceptance are NOT VERIFIED. Do not uninstall an existing worker app to install the debug candidate.
