# Test Booking notification permission and delivery audit

18 December 2026. **Not fully resolved: physical Android receipt and popup have not been verified.** No publication, sender deployment, database changes, scoring changes or production sending were performed.

## Root cause: confirmed defect versus physical-device unknown

The reported sentence comes from `practice.permission`. The original JavaScript `sendPracticePush` mapped **every unrecognized native `prepare` refusal** to `permission`, including native `invalid_session`. This was demonstrably incorrect: invalid session/setup is not evidence of notification denial. The native plugin additionally collapsed all Android runtime/app/channel failures to one boolean `canNotify`; after asynchronous token retrieval it collapsed permission, expired session and account mismatch into `busy`.

The original native check was **not cached**: it already read Android `POST_NOTIFICATIONS`, `NotificationManager.areNotificationsEnabled()` and the `practice_bookings` channel. A granted Android 13 runtime permission does not mean the app or this channel is enabled. A blocked practice channel can therefore produce the reported error even when the phone's main permission is granted. The shared Capacitor check is different: on Android below 13 it returns granted without checking app/channel settings, and on Android 13+ it checks runtime permission rather than practice-channel availability. Test Booking did not use that shared check.

**The exact cause on the reporting phone cannot be established from here.** There is no attached physical device, installed-build identification, own-worker session or device permission snapshot. It would be incorrect to say that phone definitely denied permission, that a cache caused it, or that Firebase caused that exact sentence. The fixes address the confirmed classifier defects and missing recovery, not an invented physical cause.

## Changes

- Native preparation and post-token checks now return distinct explicit runtime-denied, app-disabled, channel-blocked, missing-channel/setup, identity, expiry and real-work reasons.
- The fresh native notification snapshot exposes only permission/channel metadata, not credentials or tokens. The existing high-importance practice channel, ringtone and vibration remain unchanged. Blocked channels are not silently recreated or bypassed.
- Only explicit denial becomes “Please enable notifications.” Unknown native refusal, malformed token fingerprint or native exception becomes “Notification setup is incomplete. Please try again.”
- Open Settings opens this app's notification settings, or the blocked practice channel's settings; application details is the fallback. Return via Capacitor foreground or document visibility rereads the OS and clears stale denial without sending another request.
- Removed the stale React `fcm_token_status` precheck: native preparation obtains the current Firebase token hash; the authoritative server still requires an active own Android token and an exact hash match. No token synchronization or token writes changed.
- OFF/validate responses and provider failures have service-unavailable messages, not permission messages. Internet-unavailable checks happen before sending. Ambiguous provider/network acceptance still waits for receipt and does not offer immediate retries.
- Accepted request and actual device receipt have distinct labels. Local completion no longer claims readiness for real notifications. English/Hindi/Telugu are included.
- The existing synchronous click lock, practice expiry, uncertain-send waiting, server journal quota and native receipt deduplication remain in place.

## Production backend audit (read-only)

The hosted `send-practice-notification` returned **HTTP 503, `approval_required`, `sent:false`** to an intentionally invalid, empty audit request. This confirms the live delivery gate refuses sending; it does not disclose the private setting's exact stored value. Source accepts exactly `on` or `validate`; all other values refuse. **Neither mode was activated or changed.** No deployed source download was available, so staged-source equivalence is not certified.

`practice_push_attempts` exists and contains **zero attempts** at audit time. RLS is enabled; there are no client policies, and table access is limited to postgres/service-role. `claim_practice_push_attempt` and `record_practice_push_outcome` are security-definer and executable only by postgres/service-role. Workers cannot directly write the journal. The live claim function uses a per-user advisory transaction lock, refuses duplicate and unexpired outstanding attempts, and counts every outcome toward three claims per rolling hour; the outcome writer changes only the matching user/practice row while it remains claimed. These definitions were read, not executed. Absence of attempts does not prove why a specific phone failed before reaching the endpoint.

**Additional compatibility finding:** the existing repository deployment copy in `supabase/functions/send-practice-notification/` is older than the reviewed staged source. Its adapter requires both a named pilot user and token hash (empty pilot settings refuse everyone), and its core lacks the newer approval/suspension/blocking/activity/deletion eligibility checks. Its OFF/validate controls, own-token/session binding and real-work checks remain present. This is a confirmed source divergence, not proof of the currently hosted function revision. Neither deployment copy nor staged sender was edited. **Do not activate the old copy.** Before any approved pilot/general rollout, back up the actual hosted function, compare its revision, and separately approve deployment of the already prepared eligibility-aware staged version. A corrected client alone cannot resolve these server gates.

The staged sender verifies Supabase Auth before worker reads; resolves exactly one worker by verified `user_id`; checks approval/legacy eligibility, suspension/blocking/activity/deletion before claiming and immediately before Firebase; requires the current active own Android token/hash; checks real work twice; claims one outstanding attempt and the existing three-per-hour allowance; sends data-only `PRACTICE_BOOKING`, high priority, finite TTL; records provider acceptance independently of phone receipt. Validate-only explicitly delivers nothing. No customer booking or financial/dispatch mutations exist in this path.

## Firebase and token findings

Android package `app.didisnow.worker` is configured for Firebase project `didi-now-worker-7b4cb`. The sandbox's connected Firebase credential binding exists, its signing key parses, its client-email field is present, and its project matches the Android configuration. **No credential value was logged or included here.** This is structural/configuration verification, not a successful live OAuth/FCM submission or proof of deployed runtime credential parity.

Aggregate production worker state: **43 active Android registrations with a token; 7 Android registrations missing a token; 1 missing registration with no platform**. Raw tokens and personal identities were not retrieved into this report. There is no known authorized worker for the reporting phone; its current token, freshness and provider validity remain unverified. A token labelled active can still be stale at Firebase. Native token retrieval and server hash/status checks remain the proper own-device checks.

## Native routing and isolation

`MyFirebaseService` handles `PRACTICE_BOOKING` before production telemetry, heartbeats and booking routing. `PracticePushReceiver` checks own session, exact practice ID/expiry/hash, duplicate receipt and maximum 30-second preparation-to-receipt delay. It yields to real work, posts the isolated practice notice and attempts the practice activity only when foreground/unlocked, otherwise an optional overlay service when permitted; tray tap remains the fallback. `PracticeAlertView` uses the existing ringtone/vibration and local practice Accept/Reject, not real acceptance RPCs. It is an isolated view, not the live booking activity; visual equivalence is not claimed without phone review.

No real booking, assignment, dispatch, worker availability, score, customer notification, earnings, commission, payout, real OTP, FCM synchronization or heartbeat code was changed. Real offers preempt practice as before.

## Android state matrix and physical checklist

All real-device rows below remain **NOT VERIFIED**. Browser native fixtures and Robolectric tests do not certify FCM/OEM delivery.

| State | Intended behavior and limitation |
| --- | --- |
| Foreground, unlocked | Genuine data push → own-session receipt, notice, practice activity; verify sound/vibration and Accept/Reject. |
| Background, unlocked | Native receiver if Android/FCM delivers; optional overlay may open; otherwise tap notice. Background activity launch is not promised. |
| Removed from recents | Not equivalent to force-stop on standard Android; OEM policies may kill/restrict delivery. Verify on each target OEM. |
| Locked | Native notice/optional overlay subject to lock screen and OEM policies; no guaranteed screen wake/full-screen popup. |
| Notifications denied | No request is sent; explicit message and app/channel settings. |
| Notifications subsequently enabled | Return rereads current settings; no automatic send. Tap Send again and verify receipt separately. |
| Token missing/invalid/changed | Setup/token/device registration message, no permission accusation. Return Home for existing registration repair; retry after status refresh. |
| Offline | Internet message; no send before detected disconnection. A connection lost after submission remains ambiguous until expiry. |
| Battery optimization/Doze | High priority is an attempt at timely delivery, not a guarantee. Delays beyond the practice receipt window are intentionally refused. |
| Full-screen permission unavailable | No `USE_FULL_SCREEN_INTENT` permission is requested or required. App manifest explicitly removes it; tray/optional overlay are fallback paths. |
| Force-stopped in Android Settings | Do not promise receipt or popup; reopen the app to leave the stopped state before a new attempt. |

Firebase describes high-priority delivery as an attempt, with limited background processing and possible deprioritization: https://firebase.google.com/docs/cloud-messaging/android/message-priority . Firebase explicitly documents manually reopening after Android force-quit from device settings: https://firebase.google.com/docs/cloud-messaging/flutter/receive?hl=de .

Before any delivery pilot: obtain a separately approved deployment/validate/on window, use an authorized own worker and physical device, record installed build, runtime/app/channel settings, OEM/Android version, fresh own registration, provider/journal response, actual receiver receipt, tray/overlay/activity, sound/vibration and local outcomes. Verify a second worker gets nothing; compare operational/financial records before and after. Restore OFF immediately after the approved window. No pending SQL is needed merely to test the frontend corrections; replacement of the older sender copy remains a separately approved deployment gate.

## Verification results

- Focused practice/client/sender/isolation regressions: **155 tests / 7 files passed** after the latest frontend correction.
- Final complete frontend regression suite: **2,105 tests / 216 files passed** after all app corrections.
- Platform TypeScript checks: latest app change reports **build OK**.
- Production build, clean Android synchronization and permission/asset verification passed: **108 production files** match byte-for-byte, plus two expected Capacitor-generated bridge files.
- Targeted lint passed for all changed TypeScript files.
- Real screen with stubbed native API and network: English/Hindi/Telugu 320px denial, settings return without resend, hosted-OFF message, unknown setup message and isolated local rejection passed; desktop request/receipt separation and detected-offline/no-request behavior passed. All screenshots are **simulated evidence**, not real FCM/device delivery.
- Native compilation: **BUILD SUCCESSFUL**; **167 tests / 23 suites**, zero failures/errors/skips, including four Android app/channel/runtime permission tests at API 28/33.
- The initial isolated compile stopped because its temporary folder omitted the repository's asset-check script; correcting temporary staging resolved it. No production code workaround was used.
- APK integrity, v2 debug signature and metadata verified: `app.didisnow.worker`, **10.0.11 (111)**, minSdk 24, targetSdk 36. **109 packaged public files** match the synchronized payload; the only production omission is `sounds/.gitkeep`. New practice settings/recheck/messages and existing Score History route are present.
- APK SHA-256: `a536f519b63fce2625ab99b220fb2795a071e9dd4c2ca9e19f70d4de4feedcd5` (56,658,458 bytes).
- Independent review found one stale Android asset issue in its earlier snapshot. The subsequent clean production build/sync fixed it; source-to-native byte comparison and final APK assertions verify the practice fixes are packaged.
- ADB reports **no connected physical device**. No genuine FCM send, phone permission status, native popup, OEM/background/locked behavior or real-worker isolation has been certified.

## Modified files

- `src/lib/practiceNotification.ts`
- `src/pages/TestBooking.tsx`
- `src/i18n/practice.ts`
- `src/lib/__tests__/practiceClientSend.test.ts`
- `src/lib/__tests__/practiceTrainingFlow.test.tsx`
- `android/app/src/main/java/app/didisnow/worker/PracticeNotificationsPlugin.kt`
- `android/app/src/test/java/app/didisnow/worker/PracticeNotificationPermissionTest.java`
- `roadmap.md`, this report; project practice-isolation memory updated.

## Test APK installation precautions

The candidate retains **10.0.11 (111)**; it is a debug-signed test package, not a store release. Use a dedicated authorized test phone. Android may refuse installing over a differently signed production app; do not uninstall a worker's production app or erase its data merely to bypass that protection. This package cannot override the hosted sender's approval gate. Native changes require this APK/new native binary, not a JavaScript-only update.

## Recommendation

**GO only for controlled testing of the app corrections. NO-GO for claiming the physical-device issue resolved, production practice activation or publication.** Genuine FCM receipt and native popup/action/sound verification on a phone are still required. The hosted approval gate currently refuses all practice requests, and the older repository sender must not be activated without the reviewed eligibility-aware replacement. Owner approval is required for sender deployment/activation and release; none is implied by this code/APK preparation.

The platform permits commits on the current branch but does not permit fetch/branch switches/PR creation through available tools here. No PR/merge or remote synchronization claim is made. Existing production connections and configuration are preserved.
