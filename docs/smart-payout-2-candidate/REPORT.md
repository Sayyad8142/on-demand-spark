# Didi Now Partner — Smart Payout 2.0 isolated implementation candidate

20 December 2026. **Candidate only; not production adoption.**

## Outcome

A separate app mode displays a mock-backed payment registration journey, ten-segment eligible-booking progress, instant/daily/weekly UPI plans, accepted-bank daily Cashfree plan, missing/verification/processing/review/failure/returned/held states, immutable completed-booking payout details, expandable consolidated payment history, message previews and tap-only English/Hindi/Telugu speech.

Normal Worker App builds retain existing signup, payouts, earnings, booking, availability, OTP and scoring screens. No shared migration, provider activation, transaction, document upload, publication or deployment was performed. Existing financial calculations were not changed. Local bank validation was extracted byte-for-byte into a pure module so preview imports do not initialize the authenticated client; existing callers re-export the same functions.

## Isolation and gate

- Only `smart-payout-candidate` Vite mode starts the preview. It returns from bootstrap before storage/session restoration, telemetry, community warming or notification-language synchronization.
- Preview language changes do not overwrite production browser/Capacitor language preferences.
- Candidate reads only `readSmartFixture`; its snapshot revision/account are validated. No real financial API adapter is activated.
- UPI collection authorization is **false** in every fixture. UPI input is disabled; no UPI ID is sent, registered, provider-verified or persisted. A local syntax-only checker is prepared and tested but cannot establish ownership or eligibility.
- Bank fields and Camera/Gallery OCR reuse the current local scanning/validation controls. Preview submission validates locally, clears account digits and explicitly says nothing was submitted. Secure passbook upload is deliberately blocked pending the approved private upload/consent/service contract.
- The Android staging build uses a separate `app.didisnow.worker.smartpayoutcandidate` package and “Didi Payout Preview” label, disables app delivery services/receivers and Firebase initialization/configuration, bypasses production native heartbeat/ACK/OTA and removes production deep-link ownership. These changes occur only under `/tmp` through the reproducible staging script; production native source/configuration remains unchanged.

## Screens and behavior

| Feature | Candidate result | Production adoption requirement |
|---|---|---|
| Optional signup | Bank-first, scanner at top, Camera/Gallery/manual fields, account confirmation, IFSC validation, inactive UPI information, Skip for now | Approved registration/passbook endpoint and worker consent |
| Instant UPI | Explicit server count, remaining opportunities, first-three progress area | Approved eligible-booking contract; provider authorization |
| Daily UPI | Count 4–10, explicit remaining-before-weekly, 8 PM processing time | Daily settlement engine and immutable earning assignments |
| Weekly UPI | Count 11+, Saturday 8 PM, neutral bank-upgrade action | Weekly settlement engine and migration/advance notice |
| Accepted bank | Daily Cashfree NEFT independent of count; upgrade reminder disappears | Accepted bank + accepted passbook + actual server bank eligibility |
| Missing/checking | Recorded pending earnings, add-bank action or verification progress | Actual ledger and actionable server reasons |
| Completed bookings | Exact earning amount, assigned plan, actual status, own expected time | Parameterless own-worker read; immutable per-booking plan |
| History | Amount/date/method/plan/status/reference, expanded included bookings, manual settlement distinct | Complete/cursor history with reconciled membership and no double payment |
| Countdown | Server snapshot + monotonic elapsed time, refresh at lease/cutoff; no negative time | Fresh server timestamps, consistent state precedence |
| Audio | Tap-only native TTS/browser fallback, dynamic counts, language fallback message, repeated tap stops; navigation/background/booking/critical activity stops | Physical voices, audio focus and real alert/OTP coexistence verification |
| Notifications | All requested categories prepared as localized message previews only | Server event IDs, dedupe/expiry, due-earnings gate and advance communication |

A filled booking segment means an eligible booking has completed, **not that money was paid**. Current worker plan never reclassifies historical booking earnings. Payout status is independent of booking count. Monthly/lifetime successful transfer counters are not used.

All displayed amounts, accounts, transactions, references and histories are invented fixtures clearly labelled “Sample data · No real payments”. The fixed mock epoch starts 20 December 2026 at 10 AM IST, advancing monotonically across responses. Screenshots are not provider or real-account evidence.

## Authoritative financial API dependencies

The read-only Admin snapshot `71f17d16` did not contain a matching three-stage contract in the searched source/docs. This candidate does not claim that new APIs/providers are installed or live. `ADMIN-HANDOFF.md` supplies the proposed strict contract, activation/consent boundaries, financial concurrency and reconciliation requirements, migration/rollback gates and requested Admin response.

The proposed schema includes explicit plan/method/eligible completed count/remaining counts/readiness, current status and balances, server_now/valid_until/next_processing_at, exact booking earnings/assigned plan/status and payment membership. Account mismatches, unknown fields/enums, contradictions, unsupported bank activation, duplicate earning membership and unreconciled consolidated amounts fail closed rather than being repaired by the app.

Pending required decisions: boundary semantics at completed count 3/10; pre-existing booking inclusion policy and effective date; global status precedence; sum/overlap semantics for balances; eligible booking definition including cancellations/refunds/reversals; delayed/failed/returned retry policy; private passbook destination/retention/ownership verification; provider fees/approval; explicit advance communication.

## Verification

- Frontend regression on the final code: **221 files / 2,201 tests passed** (single worker). An earlier run overlapped source corrections and failed on missing validation imports plus two PGlite start-up timeouts under load; the imports were fixed and no test or limit was weakened.
- Focused candidate and signup-preservation tests: 124 passed (contract thresholds, bank eligibility, immutable booking plan, duplicate/unreconciled payments, countdown, isolation, UPI syntax, voice, optional-bank signup).
- Normal production build and candidate-mode build both succeed; TypeScript build log clean; lint has no errors.
- Browser checks (dev harness and the compiled candidate): en/hi/te, 320/360/1280px, all stages and statuses, completed-booking classification, consolidated history, UPI disabled, Skip, account switch, retry and offline recovery. The compiled candidate made **no request outside its own files** and left the saved app language untouched.
- Independent review: 1 high and 2 medium findings, all corrected and re-tested.
- Isolated Android build: BUILD SUCCESSFUL, **167 native tests, 0 failures**. APK `app.didisnow.worker.smartpayoutcandidate`, label "Didi Payout Preview", 10.0.11 (111), debug-signed, SHA-256 `d4aae267b49e40b5f9a588c80c6585cff532f183d883a3ba52b2a6122fb6a07d`, no Firebase configuration file inside. It still contains two unreferenced older copies of the preview screen file from earlier builds in the same output folder; they are never loaded.
- Not done: no phone was available, so nothing was installed or exercised on a device (camera, voices, back button, audio alongside the production app). No signed-in worker session was available. No Admin contract exists yet, so nothing was checked against real money data.

## Physical-device checklist

- Install the **separate preview package**, not over the production worker app. Do not sign in or submit real account documents in the preview.
- Confirm launch, Android hardware back between sections/minimize, 320px equivalent font scaling, portrait scrolling, dark system WebView compatibility and keyboard/manual entry.
- Camera/Gallery scan with owner-authorized sample document, leading-zero account, manual edits during scan, confidence warnings and independent confirmation; no image retention/upload.
- English/Hindi/Telugu voices present/missing, repeat tap stop, background/resume and speaker unavailable; verify production app's booking/Start/End OTP sounds are not interrupted on the same phone.
- Future connected staging requires two genuine worker accounts, actual ledger reconciliation, contract refusals, immutable old booking plans and provider-confirmed success. The preview does not certify these.

## GO / NO-GO

**GO for isolated visual/Android candidate testing** once builds and packaging checks pass. **NO-GO for production adoption, UPI collection/activation, financial transfers, live notifications, secure passbook submission or claiming genuine payment delivery.** Owner approval and authoritative Admin contract, provider/privacy readiness, real-account verification and physical Android tests remain required. No PR/merge/publish was performed; platform Git rules do not permit agent branch switching or remote operations.

## Modified files

- `src/main.tsx`
- `src/App.tsx`
- `src/i18n/config.ts`
- `src/i18n/smartPayoutMessages.ts`
- `src/pages/SmartPayoutCandidate.tsx`
- `src/lib/smartPayout.ts`
- `src/lib/smartPayoutFixtures.ts`
- `src/lib/bankValidation.ts`
- `src/lib/bankOnboarding.ts`
- `src/components/bank/BankFields.tsx`
- `src/hooks/useSmartPayoutVoice.ts`
- `src/components/payouts/smart/SmartPayoutViews.tsx`
- `src/components/payouts/smart/SmartSignupPreview.tsx`
- `src/lib/__tests__/smartPayout.test.ts`
- `src/lib/__tests__/smartPayoutIsolation.test.ts`
- `src/components/payouts/smart/SmartPayoutViews.test.tsx`
- `src/hooks/__tests__/useSmartPayoutVoice.test.tsx`
- `roadmap.md`

Additional handoff/report/build rules are in `docs/smart-payout-2-candidate/`.

## Reproduction

From the project root, after dependencies and Android SDK/JDK 21 are installed:

```sh
bun run test --maxWorkers=1
bun run build
rm -rf /tmp/smart-payout-build
bun run build --mode smart-payout-candidate --outDir /tmp/smart-payout-build
ANDROID_HOME=/path/to/android-sdk bash docs/smart-payout-2-candidate/build-isolated-apk.sh
```

Use a fresh `SMART_STAGE` path if re-running the APK staging script. Its output is a debug-signed test package, not a production release. The script disables production FCM/heartbeat/boot delivery only in its staging copy. Do not copy its native configuration back into the production tree.

## Voice deliverable

`VOICE-GUIDANCE.md` contains the exact en/hi/te scripts for instant, daily, weekly, bank, checking and missing-details states. Remaining opportunities/counts are interpolated from the candidate server response. They are spoken only after a tap; no new channel or background alarm is added.
