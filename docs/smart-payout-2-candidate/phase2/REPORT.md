# Smart Payout 2.0 — Phase 2 isolated Worker preview

20 December 2026. Existing Worker App and separate Didi Payout Preview preserved. No production candidate RPC call, UPI collection, payment initiation, backend deploy, migration installation, production setting change or publishing.

## Corrected preview

Main card describes the **next eligible booking**: 0/1/2 completed gives 3/2/1 instant opportunities; exactly 3 becomes daily with 7 opportunities remaining before weekly; exactly 10 becomes weekly. Original booking 3 is instant and booking 10 is daily. Backend-supplied certified historical counts do not reset after payment failure. Accepted bank uses daily Cashfree independent of count. Progress segments show completed eligible bookings, never successful payments.

The compact pink-and-white card separates next plan, progress and actual payment status. Existing pending bank review keeps UPI. Only server-confirmed bank eligibility swaps the next plan. Proposed passbook grace shows only with explicit approved server deadline; expiration asks for latest review status and does not switch off payments locally.

Next processing uses confirmed eligible obligations, server time and monotonic elapsed time. No calendar-derived payment timestamp and no negative countdown. Mixed daily/weekly earnings retain original classification; earlier daily money stays visible after weekly transition. Expandable breakdown shows each original schedule and state. Approval pending, processing, held/review, unknown, failed, returned and delayed have distinct text with no invented time. Instant opportunity is not a countdown to a transfer.

Completed cards retain original booking classification. Exact consolidated history includes each amount/classification, actual recorded method, status/reference and immutable member IDs. One combined Saturday payment includes both daily and weekly earnings; all its views are consistently paid, with no next-processing duplicate. Failed/returned attempts are not added into balances or treated as fresh earnings. Manual settlements are explicitly not bank transfers.

## Contract alignment

Read the owner's Admin handoff, SQL and synthetic rehearsal evidence. The current candidate is inactive and missing revision, response expiry, financial-status summary, exact transfer membership and pagination. Its next-booking boundary logic is already correct. Its staged bank-upgrade function rewrites queued original classifications, which conflicts with Phase 2 and must be corrected by Admin before adoption. `COMPATIBILITY.md` separates retained Admin fields from required additive proposals. The Worker typed adapter contains no transport and no separate financial API. It rejects missing/incompatible/expired/uncertified/account-mismatched responses; normal production screens remain unchanged. The proposed active fixtures are Worker-authored samples, not approved Admin fixtures. The unchanged inactive Admin fixture is exercised directly; setting it active cannot supply its missing fields. Unresolved owner-settled/historical-unknown state semantics are also documented as incompatibility, never converted to payable money.

## Voice and notifications

Tap-only English/Hindi/Telugu guidance explains next plan, counts, confirmed processing date, bank upgrade, verification pending and payment/provider delays. Repeat tap, navigation/background and booking/OTP events stop guidance. Browser voice simulations verify behavior, not physical Android voices/audio focus. Eighteen actual candidate-mode simulated voice checks covered en/hi/te stage and delay guidance, no autoplay, correct locale and repeat stop. Notification previews read typed sample contract events with stable unique IDs and known message keys, including advance notice, first payout, stage transitions, last instant/approaching weekly, Saturday settlement, bank activation, grace and approval/processing/success/failure/return. No notifications are sent. Live event expiry, delivery/attempt ordering and effective policy date remain Admin dependencies.

## Verification

- 133 focused contract/display/voice/isolation tests passed, including the unchanged Admin-provided inactive fixture, 0/1/2/3/4/9/10/11 boundaries, old-booking classifications, historical failures, same-snapshot pagination, combined payment reconciliation, bank upgrade during processing and approved grace.
- Final full regression passed **222 files / 2,266 tests** after all review and consistency corrections.
- Latest platform TypeScript check: build OK. Focused lint and whitespace checks passed. Both ordinary production and dedicated candidate bundles compile; compiled entry points prove that normal production still uses its original bootstrap and does not import the candidate.
- Browser checks passed at 1280, 360 and 320 widths; en/hi/te scenarios had no horizontal overflow. Actual candidate-mode checks passed with no production financial requests/mutation calls, unchanged existing language preference, and simulated tap/repeat/OTP audio interruption. Actual candidate notification previews, grace, expired fallback and booking 3/10 cards were checked. The normal Worker sign-in screen also passed a browser check with no candidate RPC request. Screenshots are invented fixture data, not real payments.
- Independent review found one medium combined-sample consistency issue; corrected it and added a cross-view test. No follow-up review was needed.
- Separate Android build succeeded; 23 native suites / 167 tests, zero failures/errors. Package `app.didisnow.worker.smartpayoutcandidate`, label **Didi Payout Preview**, version **10.0.11 (111)**, Android Debug signature verified. Synchronized bundle verifier passed for all files; APK has 167 public assets.
- APK SHA-256: `fb27d6d710884759148f04de6ed42501873e842082824867b53dccd3a40aa699`.
- Android inherited manifest permissions remain in the isolated APK, but delivery services/receivers/Firebase initialization and production deep links/heartbeat/OTA are disabled in the staging copy. No production native file was changed. Physical permission/audio behavior remains unverified.


## Modified files

- `src/lib/smartPayoutAdmin.ts`: pure typed Admin adapter, inactive fallback and snapshot merger.
- `src/lib/smartPayout.ts`: corrected next-booking validation, exact membership, failed/returned attempt handling, obligation/grace display timing.
- `src/lib/smartPayoutFixtures.ts`: labelled additive envelope, boundary/history/failure/mixed/combined/grace/pagination samples.
- `src/pages/SmartPayoutCandidate.tsx`: safe fallback, load more, contract-backed notices and timing views.
- `src/components/payouts/smart/SmartPayoutViews.tsx`: compact progress, exact history, earliest obligation breakdown, approved grace/hold guidance.
- `src/i18n/smartPayoutMessages.ts` and `src/hooks/useSmartPayoutVoice.ts`: en/hi/te guidance.
- Existing smart payout tests plus `src/lib/__tests__/smartPayoutAdmin.test.ts`: contract and cross-view consistency cases.
- `docs/smart-payout-2-candidate/phase2/`, roadmap and candidate architecture note.

No production payout, auth, financial API, shared SQL, booking, OTP, availability, score, dispatch, native alerts or payout provider implementation was edited in Phase 2.

## Physical-device checklist and remaining gaps

ADB lists no attached device. Android installed voices, audio focus against real alert/OTP playback, camera/gallery/passbook behavior, background/navigation, Android back and actual installation remain unverified. No live worker contract or provider behavior was tested; such calls are unauthorized. No historical count certification or financial reconciliation was performed here. Secure document submission and notifications remain OFF.

Use the debug test APK only as Didi Payout Preview; its separate application ID cannot replace Didi Now Partner. It carries sample data only, no production Firebase/deep-link/delivery/heartbeat services. The APK is not a production release or proof of a transfer.

## GO / NO-GO

GO for continued isolated preview review and controlled APK testing once the listed checks pass. NO-GO for shared contract adoption, real candidate RPC calls, UPI collection, live notification delivery, bank/payout policy changes or release. Wait for final Admin agreement/golden fixtures, owner authorization, restored-copy financial rehearsal and physical Android checks. Nothing was published or deployed.

## Controlled installation

Use only `Didi-Payout-Preview-Phase2-10.0.11-111-debug.apk`. Android may ask to allow installation from your file manager. It installs as **Didi Payout Preview** beside the normal Worker app; do not uninstall the normal Worker app. The debug signature is not the production release key. No physical installation was performed here; if Android refuses to update an older preview with a different debug signature, remove only the separate preview package after confirming its name. This sample app contains no real worker earnings or payment actions.

The candidate opens directly on the sample payout screen. Expand **Test controls · Not worker-facing** to choose `stage-0`, `stage-3`, `stage-10`, `mixed`, `combined`, `grace`, contract errors or pagination. Change language with the three buttons. Use Completed bookings/Payment history for original classifications and exact included members. Test controls are not intended for the real Worker app.
