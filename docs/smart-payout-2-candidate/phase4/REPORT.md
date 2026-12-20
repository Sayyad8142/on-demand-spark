# Smart Payout 2.0 Phase 4 — final isolated acceptance candidate

## Result and scope

The separate **Didi Payout Preview** retains the approved compact pink-and-white payout experience and adopts the latest Admin handoff, owner-identified **70d1e5f4**, over Worker baseline **8ab8d340**. The contract is **smart-payout-worker-v2**, policy **smart_booking_v2**, proposed RPC **get_my_smart_payout_contract()**. APK package **app.didisnow.worker.smartpayoutcandidate**, name **Didi Payout Preview**, version **10.0.11 (111)**. No competing response schema or payout engine is introduced.

The entire archive manifest was hash/size verified. The 37 original fixtures and their authorization flags remain byte-identical. All 19 additional labelled active synthetic fixtures are added separately. Grace and 14 notice events are adopted as strictly **nonfinancial synthetic sidecars**, not additional response fields. The exact Admin adapter is copied verbatim; the shared validator differs only in its import targeting a pinned alias of Zod 4.1.12, avoiding an upgrade to the production app's Zod 3. The former shared-module path re-exports this single source.

## Presentation retained and finalized

Next-booking thresholds remain backend-owned: at exactly 3 completed → daily next; at exactly 10 → weekly next. Booking 3 stays instant; booking 10 stays daily. Original classification and actual settlement route are displayed separately, without a stale Saturday countdown after an approved bank route. Seven exclusive balances, ten-segment progress, independent payment status, earliest approved processing and breakdown, expanded exact membership, bank upgrade, local Camera/Gallery/manual bank form and tap-only English/Hindi/Telugu speech remain.

Verified references unavailable in the contract are explicitly labelled unavailable. Approved grace shows only the supplied fictional deadline; unapproved/missing grace has no invented time/status. Notification previews preserve exact event IDs/account/order/expiry and delivery OFF; no delivery journal or live notification is implemented. Missing remaining counts in a notice show unavailable rather than an inferred value.

Plan A bank-only and Plan B UPI stages are independent, both production OFF. The Cashfree sample works with both UPI flags false, hides UPI collection and allows Skip/no-method earnings/onboarding. The review found that Skip initially entered a blocked bank-only state; this was corrected and covered by a test and browser acceptance. No financial authorization was broadened.

An explicit **staging-only native audio-focus harness** requests a short local alarm-stream beep and transient focus, yields payout speech, releases focus/tone on completion/background/destroy, and never sends a booking or notification. It is copied into the temporary separate APK tree only. Its compilation is not evidence of physical sound/focus acceptance.

## Compatibility and genuine remaining gaps

Latest handoff resolves combined Saturday daily+weekly synthetic membership, mixed history, grace sidecars and notification previews. It supplies empty booking continuation envelopes and same/changed revisions. It does **not** supply populated booking pages or payment continuation pages. The new bank-upgrade fixture is original instant, updated bank, no approved processing time—not the requested original-weekly-to-bank timed case. Verified UTR, live grace/source/status and live notice event/deduplication definitions remain unapproved/absent. Exact file/source requests and before/after matrix are in COMPATIBILITY.md. No resolved revision/expiry/membership/immutable-plan blocker is repeated.

Admin's comparison text references Worker cccf5462; that snapshot's old schema critique does not apply to 8ab8d340, which already adopted v2. The handoff is used for exact contract/fixtures, not to replace the newer Worker implementation with the old comparison files.

## Verification

Final counts, build/APK hash and evidence are recorded in VERIFICATION.json. The full suite passes 223 files / 2,395 tests; native tests pass 23 suites / 167 tests; both builds pass. The focused suite passes 262 tests; the main and compiled browser suites each pass 142 checks plus targeted expiry, manual-form and normal-app flows; 40 screenshots are inventoried. All 56 fixtures pass the exact draft 2020-12 JSON Schema and shared semantic validator unchanged. Context-specific adoption safely rejects expired and switched-account contexts; uncertified responses retain the existing experience; 35 original authorization-OFF replies still fall back in the production adapter. The separate preview can inspect unchanged original OFF data with flags visible, never turning it into active production authority.

Focused tests cover originals/new inputs, thresholds, independent configurations, no-method Skip, balances, immutable routes, membership, revision/lease preservation, expiry/refetch, network/account failure, strict optional fields, sidecar deadlines/notices and staged harness safety. Browser checks cover original/additional fixtures, three languages and 1280/360/320 widths, speech simulation/yield, exact expanded history, Cashfree registration/Skip, account switching, network/offline recovery and no hosted financial reads/writes. Android native tests/build and payload/signature checks are recorded separately. The normal app is checked at its normal sign-in screen with no candidate reader call; eleven production bootstrap/payment/native/configuration files are byte-identical to 8ab8d340.

**Physical Android acceptance: NOT RUN.** ADB lists no connected device. No genuine authenticated staging worker/provider, real passbook submission or production alert was used. Use OWNER-ACCEPTANCE.md for a short sequence and PHYSICAL-ANDROID-CHECKLIST.md for full evidence requirements.

## Release decision

**GO for isolated synthetic preview review and controlled physical-device testing.**

**NO-GO for production adoption, Cashfree rollout activation or UPI activation.** Each plan needs its separate owner/backend/security/history/device gates; Cashfree must not wait on UPI-specific approval alone. Live passbook workflow, two-account reader isolation, historical certification and provider reconciliation remain external gates. See RELEASE-CONFIGURATIONS.md. No financial action, production preference change, migration installation, deployment, publication, real passbook upload or Firebase connection was made. Normal Worker App remains unchanged.

## Modified scope and revision

Candidate-only presentation, fixtures/adapter/shared-contract import, preview sidecar/configuration helper, focused tests and translations; isolated APK build/harness overlay; pinned alias dependency/lockfile; candidate architecture note; Phase 4 evidence/report/checklists and roadmap. The normal app's earnings/bank/payment/booking/native sources are not edited. The final commit is supplied with the delivery; no repository push/merge/PR or publication is performed here.
