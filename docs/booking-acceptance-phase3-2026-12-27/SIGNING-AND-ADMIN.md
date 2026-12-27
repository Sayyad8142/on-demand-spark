# Signing and Admin status — 27 December 2026

## Verified source and signing process

Current saved source descends from ad3ed79de9b69b6868a567b21703e663dec1c7a0; includes the later Phase 2 evidence commit 394cf5dc. Production application ID remains app.didisnow.worker; version metadata remains 10.0.16 / 116 pending Play maximum confirmation. No production version was guessed or advanced.

- android/app/build.gradle reads android/keystore.properties (ignored and external to tracked source), or DIDI_KEYSTORE_FILE, DIDI_KEYSTORE_PASSWORD, DIDI_KEY_ALIAS and DIDI_KEY_PASSWORD. Release is unsigned without the existing material. Never substitute a debug certificate or new production key.
- scripts/android-build-aab.sh and scripts/android-release-check.sh are the supported local release preparation path, with highest accepted Play code required. The local AAB script refuses absent signing material. The owner must run it in the original controlled signing environment with JDK 21 and Android SDK 36 after final version planning.
- .github/workflows/android-apk.yml builds a debug APK and an unsigned release AAB. It injects optional GOOGLE_SERVICES_JSON, but contains no existing release-key injection/signing step. This workflow is not evidence of a production-compatible signed update.
- In this sandbox: android/keystore.properties is absent; all four DIDI signing variables are absent. Original upload-key availability in the owner's machine/CI cannot be confirmed here.
- Google Play connection is present, but a read-only generatedApks/111 request returned 403: “Google Cloud Project already in use by another Developer account.” No edit was created, no bundle uploaded and no release changed. The highest uploaded code, Play App Signing enrollment, original installed certificate and upload certificate remain UNVERIFIED. 111 is only the previously recorded live update configuration, not proof of the Play maximum.

## Owner actions, without sending secrets in chat

1. Correct the Google Play connection to the developer account that owns app.didisnow.worker. In Play Console inspect App integrity/App signing and provide enrollment status plus public SHA-256 fingerprints for app-signing and upload certificates. Inspect all tracks, inactive artifacts, drafts and internal sharing as applicable; provide the highest accepted/uploaded version code and timestamp.
2. Locate the existing keystore and alias in the original release machine or approved secrets store. Keep passwords/private keys there. Compare its public certificate with the registered upload certificate; do not create a replacement key. If unavailable, follow the existing Play upload-key recovery process only with owner approval, not an app-signing key substitution.
3. Set a new version code greater than the actual maximum using the existing version planner; keep Android and web metadata aligned. Confirm final source revision, build/sync verifier, original signing and staging/physical results. Build the signed AAB with the existing upload key. Never publish or activate an update automatically.
4. Existing workers can retain sessions only with a same-package, signing-compatible Android upgrade without uninstalling/clearing data. Source keeps didi-worker-session, Capacitor session storage, refresh behavior and application permissions unchanged. This is source preservation, NOT a performed upgrade test. If Play App Signing is enabled, an upload-key-signed sideloaded APK may NOT match Play-installed apps; Play-distributed artifacts use the app signing certificate. Test that distribution only after separate approval. Do not uninstall to defeat signature failure.

## Admin candidate/rehearsal compatibility

Read-only Dashboard snapshot is 43b1f405. Its consolidated package follows base d6de43ce; owner identifies candidate 58f91cd7. Snapshot file content is available; the separate 58f91cd7 Git ancestry is not available in the snapshot and is not independently attested here. WORKER-HANDOFF.md, sql/001_consolidated.sql, FINAL-APPROVAL-REPORT.md and BACKUP-AND-RELEASE.md were read.

Unchanged acceptance APIs: try_accept_booking and try_accept_booking_v2 with exact p_booking_id, p_booking_request_id and integer p_offer_generation; no worker ID mutation payload. Additive code/server_at/booking_request_id/offer_generation response fields and ALREADY_ACCEPTED recovery stay compatible. Worker legacy response handling is preserved; V2 refusal does not fall back to legacy acceptance. Existing accepted own assignment recovery does not create an assignment or replay financial effects.

The consolidated package requires the Worker to read exact authenticated offer/booking before display. No new public status RPC is supplied; this candidate uses an exact joined booking_requests/bookings read under the worker session. Live read-only catalog confirms booking_requests_booking_id_fkey, own-session SELECT RLS and readable id/status/worker_id/booking_type/prealert_sent fields. Native HTTPS Date supplies conservative server time; browser Date is not exposed by the checked live CORS response. Android therefore uses an authenticated native verification bridge and memory snapshot reuse. Browser-only display fails closed when no trustworthy readable server time is available; a server-time reader or CORS exposure remains an Admin-owned compatibility item, not permission widening performed here.

Rehearsal documentation explicitly excludes full backup restoration, complete payment/OTP/score/managed-auth chains and physical certification. Do not treat 43b1f405 as production installation approval. Admin must coordinate one consolidated SQL/hosted-function set, confirm full-chain readiness and compatibility; Worker installs no SQL or competing function. Backend remains unchanged by this request.

## Official references consulted

- https://support.google.com/googleplay/android-developer/answer/9842756 — distinguishes the developer-held upload key from Play's app signing key and generated distribution APKs.
- https://developers.google.com/android-publisher/api-ref/rest/v3/generatedapks/list — package/version-specific read-only generated APK signing metadata; cannot establish an unknown highest version by itself.
- https://developers.google.com/android-publisher/download-apks — generated APK acquisition workflow; no edits/uploads/commit were performed here.
