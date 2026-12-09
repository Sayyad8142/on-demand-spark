# WORKER-MASTER-FIX-0912 — Final Security Preparation (source/docs only)

Base: commit 9fc6212a preserved. Nothing deployed, migrated, rotated or paid. Shared-account payouts and OTP V2 remain off.

## 1. Tooling advisories
- cross-spawn 7.0.6 → 7.1.2 (lockfile only, within existing ranges). Used only by eslint, Capacitor CLI and Tailwind tooling; Windows-only command injection. Not in the shipped app.
- tinypool 1.1.1 (via vitest 3.2.x): test runner only, not in the shipped app. Fix requires vitest 4 (major) — deferred to a dedicated test-tooling upgrade; risk is limited to running tests on untrusted config.
- Other remaining: vite 5 dev-server advisories (dev only), ws/zod (runtime, moderate/high DoS) — candidates for Phase 2.

## 2. Service-role credential — dependency inventory (rotate together)
Edge functions in this repo reading SUPABASE_SERVICE_ROLE_KEY (platform-injected, update automatically on rotation but must be redeployed/verified):
ack-booking-delivery, admin-token-health, admin-upload-qr, booking-notifications, complete-booking-with-otp, create-worker-payout-account, dispatch-pending-bookings, extract-bank-details, fcm-keepalive, get-pending-worker-bookings, get-worker-leaderboard, notify-next-tier, report-missed-booking, send-fcm, send-practice-notification, send-webpush, send-worker-fallback-alert, update-availability, worker-boot-ping, worker-health-watchdog, worker-heartbeat, worker-keepalive-ack, worker-movement-update, worker-passive-movement.
Outside this repo (Admin must confirm): Admin Panel functions (Cashfree payouts, webhooks, reconciliation), User App functions, pg_cron / pg_net jobs that embed a bearer key in SQL, Vault secrets, any CI/GitHub secrets, external schedulers, Lovable project secret stored for this project.

## 3. Containment & rotation checklist (Admin; approval required)
1. Freeze: no payout runs during the window; announce maintenance.
2. Inventory pg_cron jobs and DB-stored keys (`cron.job` command text, vault) — read-only, no values printed.
3. Rotate JWT secret / service key in Supabase (new key generation).
4. Update secrets in Admin, User App, Worker projects and any cron SQL; redeploy every function above.
5. Verify: heartbeat, dispatch, FCM send, payout dry-read, webhooks all succeed; old key rejected.
6. Revoke the old key; review auth/DB logs from exposure date for unknown service-role use.
7. Git history rewrite only after rotation and separate approval (rotation makes the leaked value useless; rewrite is hygiene).

## 4. Start OTP contract (verified in staged SQL)
`docs/worker-fixes-2026-11-12/staged/verify_start_otp.sql`: identity from auth.uid() → worker; booking row `FOR UPDATE`; assigned-worker check; status allowlist (assigned/accepted/on_the_way); OTP row locked, issued to the same worker, attempts counted; single UPDATE to `started`. Meets requirements **if this staged version is the live one** — Admin must diff live definition.
Locking contract to share with Admin/User App: any writer of bookings.status must `SELECT … FOR UPDATE` the booking first and transition only from an explicit allowlist; User App cancel and Admin reassign must refuse when status = started/completed.

## 5. P1 findings
- CONFIRMED P1 — worker-heartbeat trusts `worker_id` from the body with service-role writes, including `repair_worker_push_health(p_worker_id, p_new_token)`. A caller could overwrite another worker's alert token (alert hijack/denial). Audit is watch-only. Fix (staged, not deployed because function changes deploy automatically and AGENTS forbids replacing this function without approval): enforce `classifyHeartbeat` outcome — reject when JWT user ≠ worker_id owner, ignore `fcm_token` unless match. Rollout: enforce token refresh first, then full reject after audit shows ~0 mismatches.
- Worker field authorization: client updates to `workers` must be limited by RLS/column grants to profile fields (name, photo, language). Admin must confirm column-level grants block approval_status, is_blocked, payout_ready, rating, tier.
- Notification-token ownership: `fcm_tokens` delete on logout scoped by user_id (OK client-side); server must enforce RLS owner = auth.uid().
- Android manifest declares USE_FULL_SCREEN_INTENT, conflicting with the "no full-screen intents" policy — confirm usage before release.

## 6. Account deletion
Client states verified in tests: pending/approved shown as pending, errors map to active_booking / outstanding_earnings / unavailable / unknown, sign-out only on completed. Server SQL remains staged.

## 8. Android release candidate checklist
- versionCode 108, versionName 10.0.08 (bump to 109 if 108 was ever uploaded).
- Upload keystore (never in repo); Play App Signing enabled.
- Permissions: INTERNET, SYSTEM_ALERT_WINDOW, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, VIBRATE, ACTIVITY_RECOGNITION, WAKE_LOCK, FOREGROUND_SERVICE(_HEALTH, _MEDIA_PLAYBACK), ACCESS_NETWORK_STATE, SCHEDULE_EXACT_ALARM, USE_FULL_SCREEN_INTENT (review). Play declarations needed for overlay, exact alarm, health FGS.
- Real-device tests (Android 10/13/14/15, one Xiaomi/Oppo): login, ON/OFF, booking alert killed/background/locked, accept race on two phones, reject, Start OTP + alarm, Closing OTP lockout, notification tap with malicious extras (no JS), account deletion request, language switch, reboot alert recovery, battery-saver.

## 9. Mac commands (signed AAB)
```bash
git pull && bun install && bun run build && bunx cap sync android
cd android
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
./gradlew clean testDebugUnitTest bundleRelease \
  -Pandroid.injected.signing.store.file=$HOME/keys/didi-upload.jks \
  -Pandroid.injected.signing.store.password="$STORE_PW" \
  -Pandroid.injected.signing.key.alias=upload \
  -Pandroid.injected.signing.key.password="$KEY_PW"
jarsigner -verify -verbose -certs app/build/outputs/bundle/release/app-release.aab | tail -5
keytool -printcert -jarfile app/build/outputs/bundle/release/app-release.aab
bundletool build-apks --bundle=app/build/outputs/bundle/release/app-release.aab --output=/tmp/rc.apks --connected-device \
  --ks=$HOME/keys/didi-upload.jks --ks-key-alias=upload
bundletool install-apks --apks=/tmp/rc.apks
aapt2 dump badging app/build/outputs/apk/release/*.apk 2>/dev/null | head -3   # confirm versionCode/versionName
```
