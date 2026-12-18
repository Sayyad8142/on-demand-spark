# Test Booking eligibility correction — final implementation report

## Decision summary

- **Source implementation: GO.** Existing account eligibility is now enforced by the isolated staged sender before an attempt is claimed and again before Firebase. The historical named-login/build-key client restriction is removed.
- **Controlled APK testing: GO for installation on the authorized pilot phone.** The client release candidate is compiled and verified; the hosted sender remains OFF and cannot be enabled by the APK.
- **Backend deployment: NO-GO in this session.** A fresh hosted backup and secure configuration require an authorized owner workflow. The approved backup attempt failed because no Supabase access token is available here.
- **Firebase validate-only / real FCM / physical Android receipt: NOT VERIFIED.** No authorized worker session or physical Android phone is available. No claim is made that a phone received a notification, displayed a native overlay, played sound or vibrated.
- **General-worker production sending: NO-GO.** It waits on successful controlled device evidence and final rollout approval. Nothing was published and no mandatory update was activated.

## Eligibility audit findings

The reviewed staged sender originally verified Supabase Auth, optional pilot settings, own-device token ownership and active real work, but did not read account approval/blocking fields. That allowed a logically authenticated but ineligible account to reach the practice claim/provider path.

The existing Worker policy uses `approval_status` and `availability_requires_approval`, with a legacy exemption for existing workers awaiting individual Admin review. Existing account restrictions also include `is_blocked`, `is_active`, `blocked_until` and `deleted_at`. No new approval mechanism was introduced.

Read-only production inspection confirmed the fields exist. The live `worker_approval_allows_online` helper retains an older legacy-rule shape; the current Worker UI explicitly refuses suspended workers. The corrected sender follows the current required policy directly, refusing rejected and suspended workers even when the legacy flag is false. No database helper or dispatch behavior was changed.

## Exact source corrections

### Staged authenticated sender

`docs/test-booking-training-2026-11-11/sender/staged/send-practice-notification/`:

- `senderCore.ts`: added the existing approval/legacy/block/active/deleted eligibility decision, fail-closed handling for missing fields/read failures, pre-claim enforcement and post-claim recheck. Added specific safe refusal reasons.
- `adapters.ts`: reads the additional existing own-worker fields through the verified `workers.user_id` linkage and returns a fresh eligibility snapshot on each check. No phone fallback, supplied worker ID or arbitrary token target is accepted.
- `index.ts` and `handler.ts`: unchanged. The exact `on`/`validate` server switch and `approval_required` OFF refusal remain in force.

Nothing under `supabase/functions/` was edited or deployed.

### Worker frontend

- `src/pages/TestBooking.tsx`: calls the authenticated own-device sender without the obsolete login/build-specific gate. The complete local practice journey is unchanged.
- `src/lib/practiceNotification.ts`: `PRACTICE_PUSH_ENABLED=true` for the release candidate; maps all new eligibility refusals. The server remains authoritative, and provider acceptance is still not treated as phone receipt/overlay evidence.
- `src/i18n/practice.ts`: friendly pending/rejected/suspended/blocked/inactive/unavailable/read-failure messages in English, Hindi and Telugu.
- Deleted `src/lib/practiceTestBuild.ts` and `src/lib/__tests__/practiceTestBuild.test.ts`.
- Added `src/lib/__tests__/practiceEligibility.test.ts`; updated focused practice client/sender/isolation tests.
- `AGENTS.md`, practice memory and `roadmap.md` record the changed release/approval boundary.

### Native Android

No Java/Kotlin/native layout file changed in this correction. The previously repaired `PracticeAlertActivity.kt`, `PracticePushReceiver.kt`, `PracticeNotificationsPlugin.kt` and `PracticeText.kt` remain intact. Synchronized web assets were refreshed because the client changed. A new APK is required to carry the release-candidate client, even without another native-source edit.

## Security and production isolation verification

Offline/mock tests prove:

- Approved and eligible legacy workers can reach their own-device flow.
- Pending, rejected, suspended, blocked, future timed-blocked, inactive, deleted, missing/ambiguous and unreadable eligibility states refuse safely.
- Eligibility is checked before any device lookup/claim and again after claiming before Firebase; a concurrent downgrade is recorded as failed and never sent.
- Anonymous/invalid logins refuse. Client-supplied worker IDs, arbitrary tokens, booking IDs, OTPs and prices are invalid.
- One outstanding attempt, duplicate/rate-limit handling and uncertain-send no-resend behavior remain.
- The only backend writes are the existing practice-only claim/outcome RPCs. No real booking, dispatch, availability, score, earnings, wallet, payout, commission, rating or production OTP path is called.
- Practice OTP `1234` remains local to `practice-*` state and cannot invoke a real booking verifier. The ₹100 remains display-only.
- Real work prevents sending and real bookings retain native priority through the previously repaired practice preemption path.
- Logs/tests do not expose raw FCM tokens, session JWTs or Firebase service-account material.

The production endpoint was checked only with an explicit invalid login while OFF. It returned HTTP 503 `{sent:false,reason:"approval_required"}`. The production practice journal count remained **0**. No production business workflow was executed and no production before/after device certification is claimed.

## Test and verification results

- Focused practice/frontend/sender suite: **8 files / 144 tests passed**.
- Complete Worker regression: **214 files / 2,064 tests passed**, capped at two workers.
- Staged Deno sender type check: **passed**.
- Platform TypeScript/build checks after the correction: **build OK**.
- Production Vite build: **passed**.
- Capacitor synchronization and shared notification/permission/bundle verifier: **passed**.
- Synchronized web assets: **109/109 byte-identical** between production `dist` and Android.
- Approved icon artwork: unchanged after restoring generator-only binary rewrites and rechecking synchronization.
- Old pilot build key/login helper: absent from active practice source and the new production/Android bundles.
- Browser (synthetic session, network and native bridge; no FCM): all seven English/Hindi/Telugu eligibility messages; strict three-field sender body; Accept, wrong/correct Start OTP, In Progress, wrong/correct Completion OTP, success, Done reset, Reject and repeat. Tested at **360×800 and 320×800**, with no horizontal overflow or page errors. All twelve screenshots were visually reviewed.

### Native Android and APK

- Native tests: **22 suites / 163 tests passed**, with zero failures, errors or skips.
- Android compilation: **BUILD SUCCESSFUL**, 348 tasks.
- Controlled-test APK: `Didi-Now-Partner-Test-Booking-Eligibility-Test-10.0.10-110.apk`, **56,659,689 bytes**, SHA-256 `1a8c64af7cec0e5b2df8777ae414f917d528a2428b0ab40674b4837c89f7303b`.
- APK ZIP integrity: passed. All **108 non-placeholder packaged web payload files** match production `dist`; the two additional files are the expected Capacitor-generated `cordova.js` and `cordova_plugins.js`, verified against synchronized Android.
- Signature: APK Signature Scheme v2, one signer, Android Debug certificate. This is a controlled test build, not a Play-signed release.
- Package: `app.didisnow.worker`; version `10.0.10 (110)`; minimum SDK 24; target/compile SDK 36.
- ADB: no physical phone connected. Compilation, JVM/Robolectric tests and APK inspection do not prove device receipt, overlay, sound or vibration.

## Attempt-limit decision

Keep **three claims per rolling hour** during controlled testing. This is conservative for initial troubleshooting and bounds nuisance alerts/provider volume. After successful physical testing, six per hour may be reviewed for general training if observed retries justify it. One outstanding attempt, atomic duplicate protection, session expiry and no automatic uncertain resend must remain. No journal SQL or limit was changed.

## Deployment readiness and owner actions

The source package is ready for the already-approved controlled backup/OFF deployment sequence, but this session cannot perform a fresh hosted backup or securely change/restore settings. The Supabase CLI is installed; its approved download attempt refused because an access token is absent. Authorized worker-session minting is unavailable for this user-managed Supabase Auth backend.

`ELIGIBILITY-ACTIVATION.md` gives the exact owner-controlled steps: select the connected Didi Now Supabase project, download and verify the current hosted function, confirm OFF, deploy only the corrected self-contained sender, validate with an authorized worker, run a bounded pilot, restore OFF and verify rollback. It also documents final general-worker activation and why no repository copy may be presented as a fresh hosted backup.

`PHYSICAL-ANDROID.md` provides the installation, complete journey, Android state/permission/token/interruption matrix and two-worker/production-isolation checklist. No physical item is marked passed from browser or unit-test evidence.

## Rollback

- Keep or restore `PRACTICE_PUSH_SENDER=off`; verify `approval_required`.
- If a future deployed correction needs source rollback, deploy only the fresh hosted backup captured by the owner, while OFF. Do not use repository source as a substitute hosted backup.
- No database rollback is required because no SQL or production business object changed. Do not drop the existing practice journal.
- Client rollback requires restoring the previous practice client files and producing a replacement package if already distributed.

## Final commit and package

The verified APK metadata is recorded above. The final source commit ID is recorded in the delivered Files copy and closing report because a commit cannot contain its own ID.
