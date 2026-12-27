# Fresh Worker launch — final preparation

Continues corrected Worker 47ee5016 and evidence 0f06c635. Owner retired old APK/session/cache compatibility; no completed booking feature rebuilt. **Signed production AAB: BLOCKED, not generated.**

## Source integration

- Latest accessible Admin snapshot: **1af48bd5**, continuing its 4bfaac0b package. Current-status handoff confirms the additional every-update assignment guard prevents an earlier trigger from clearing an assigned worker during an unrelated update. Unchanged-worker updates remain allowed.
- Supplied browser adapter is still byte-identical: authenticated get_my_offer_snapshot JSON server_at, exact offer/generation/booking state, immutable server expiry; no fallback to pushed/device time.
- Native OfferTimer, OwnOfferPreflight, AuthoritativeOfferClock, acceptance paths and active-booking refresh remain unchanged from 47ee5016. Atomic reassignment, write guards, committed-offer notifications, dedupe, unknown-delivery quarantine and own-assignment replay remain source-compatible.
- Admin reports the additive reader and private assignment guard are **not installed**. This is source compatibility, not hosted integration certification. The one consolidated Admin package remains Admin-owned; no Worker SQL or competing function deployed.

## Fresh launch only

- New native Application boundary runs once before activities/services restore account identity. It synchronously removes old background login, persisted offers/claims, ACK/auth queues, obsolete alarm/notification state and downloaded-web override. The completion marker is written last; failed writes refuse initialization and retry rather than authorize an old account.
- New pre-auth browser boundary clears old WebView sessions/auth drafts and all account startup caches before importing the login client. It preserves language and unrelated preferences. Subsequent normal starts keep the fresh login and current offers.
- Android backup restoration is disabled. Firebase SDK installation/current token is not deleted/regenerated; existing verified-session token synchronization registers the current phone after authentication. No server account, bank record, earnings, score, payout, OTP or eligibility rule is modified.
- No UI, booking/cancellation messages, three-second/X update behavior, training or financial code changed. Seventeen preservation-manifest feature/config sources remain byte-identical. The manifest changes only register the Application and disable backup.

## Automated verification

- **239 tests / 23 focused suites PASS**: offer snapshot/transport, immediate/near-expiry acceptance, repeat taps, duplicate delivery, retry/own-assignment recovery, active booking selection/refresh, cancellation/reassignment, update continuity, current token registration and fresh account storage. Existing synthetic acceptance loops and isolated PostgreSQL tests are included. No live SMS, FCM, payments or payouts.
- **31 additional tests / four suites PASS**: English/Hindi/Telugu lazy loading/display, installed-version loading and existing release planner/approved-version gates. **Total: 270 focused tests / 27 suites.**
- **Native Android-API compilation PASS**, using JDK 21 and Android API classes for the new Application/reset boundary.
- **Four isolated JVM/manifest check groups PASS**, via scripts/check-fresh-launch.sh: initial cleanup with language/current Firebase preserved; later login/offers retained; failed cleanup and retry; registered native startup and backup-disabled manifest. In-memory Android fixtures test reset logic, not physical Android delivery.
- **Two browser checks PASS**, actual served fresh-launch module: old session/cache removal with Telugu preserved; subsequent launch keeps fresh session.
- Platform build entries after changes: **build OK**. Independent fresh-launch source review: **0 critical / 0 high**.
- Full Android Gradle/Robolectric suite, signed packaging and physical Android delivery: **NOT RUN**. SDK/signing inputs are absent. No old-APK matrix is requested under the new owner decision.

## Essential build blocker

Access to the **authorized Play release setup**: owning developer account, App Signing enrollment and public upload/app-signing certificate fingerprints, confirmed highest uploaded version code across every track/draft, and the matching existing upload keystore/passwords configured privately. android/keystore.properties and all four DIDI_KEYSTORE_FILE / DIDI_KEYSTORE_PASSWORD / DIDI_KEY_ALIAS / DIDI_KEY_PASSWORD inputs are absent. No claim that the owner's key is lost.

Package remains **app.didisnow.worker**. Source metadata remains **10.0.16 / 116**, not asserted to exceed the Play maximum. The existing release planner/check/build scripts remain unchanged and correctly refuse a missing confirmed maximum. Do not guess a version, output an unsigned/debug bundle as production-ready, or replace a key. Build with scripts/android-build-aab.sh only after authorized signing and version evidence are available; provision the ordinary JDK/SDK then.

If the existing upload key is genuinely lost **and Play App Signing is enabled**, the owning account can request an upload-key reset. Google retains the app-signing key; this can preserve the listing/package and Play update identity. Any new upload key still needs the owner's explicit approval; none was created. If the app was not enrolled and the original signing key is lost, Google's documented alternative is a new listing with a new package name and key — both forbidden until owner approval.

Official sources:
- https://support.google.com/googleplay/android-developer/answer/9842756
- https://support.google.com/googleplay/android-developer/answer/9061737?hl=en

## Launch gate, separate from building

Coordinated Admin hosted readiness/installation and genuine new-build Android delivery remain unverified; approved isolated access is needed to exercise them safely. No production-connected debug APK, publication, distribution, force-update activation, live dispatch activation, signing change or production data modification occurred. Owner approval is required before either publication or live dispatch.
