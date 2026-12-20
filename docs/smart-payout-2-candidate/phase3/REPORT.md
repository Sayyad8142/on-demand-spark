# Smart Payout 2.0 — Worker Phase 3

20 December 2026. Isolated development only; no production adoption.

## Result

The Worker preview now uses Admin's **smart-payout-worker-v2** contract and **smart_booking_v2** policy from the owner-supplied **Smart-Payout-Phase2-Handoff-20261220.zip**, identified by the owner as Admin commit **86b133de**. The shared validator and all 37 fixtures are adopted verbatim. The earlier independent response proposal is retired from runtime.

The latest handoff resolves revision, expiry, independent pagination, exact membership, session-bound opaque identity, authorization flags, exclusive balances and immutable earning classification. The earlier Worker blockers described an older handoff, not the latest Admin commit. See COMPATIBILITY.md for the complete before/after matrix and remaining actual gaps.

## Corrected preview

- Separate Didi Payout Preview application retained; normal Worker bootstrap/screens/payment requests unchanged.
- All 37 supplied inputs remain unmodified. Authorization OFF is displayed and preserved; all 35 feature-OFF inputs return inactive production fallback. Only the two Admin-labelled feature-authorized specifications have feature ON; collection-only never implies execution.
- Next eligible booking is instant at 0–2, daily at 3–9, weekly at 10+, accepted bank daily independent of count. Counts/remaining opportunities come from Admin. Null historical count stays unknown.
- Original completed-booking plan is displayed separately from actual settlement_route. Bank upgrade fixture retains original instant plan and displays daily bank route, without an invented Saturday timer. No client rerouting occurs.
- Seven exclusive balances stay separate, including owner-manual ₹911 and reconciliation-pending ₹7,681 synthetic fixtures. Actual payment state remains separate from booking progress.
- Payment membership is complete off booking page, amounts are independently validated, inactive prior allocations remain visible, unknown classification is not guessed. Provider reference is omitted because absent from the contract.
- Countdown uses server time and original monotonic fixture lease even after refetch/scenario return; at expiry it refreshes and safely expires. Approved retry is labelled separately; no inactive inferred timer.
- English/Hindi/Telugu display and tap-only speech retained; exact Admin safe reason codes translated instead of falsely calling all cases payment review. Speech stops on navigation/background/repeat/booking or OTP events.
- Signup local scanner/manual entry/Skip remain; no real submission. Notifications and grace timers are not fabricated from absent contract fields.

## Verification status

**Passed: 200 focused tests; 222 test files / 2,333 full regressions; 167 Android tests / 23 suites with zero failures; normal and isolated production builds; platform TypeScript and targeted lint; 118 fixture/multilingual browser checks plus 6 expanded-history checks; monotonic expiry, production isolation and APK signature/payload checks.** The compiled preview also passed 6 expanded-history/reason checks. Final APK metadata and SHA-256 are recorded in VERIFICATION.json. The 37 individual files match their aggregate fixture inputs. The supplied synthetic SQL rehearsal response also passes shared semantics (31 bookings, 5 payments), preserving original weekly plans with updated bank routes and null processing times. Browser checks cover all fixtures, en/hi/te at 1280/360/320 widths, original/updated bank labels, speech simulation, offline/retry, sample session switch and zero production financial requests. A separate normal-build browser check confirms the existing sign-in screen and no candidate RPC. Physical Android checks remain NOT RUN (no ADB device). All 37 supplied fixtures also pass the exact JSON Schema draft 2020-12 checker. Seven selected normal bootstrap/payment/native files are byte-identical to cccf5462.

Two review findings were corrected: refetch could reset the display lease origin, and reason codes could produce invented payment-review copy. Regression tests now cover both. Imported Admin reference artifacts keep their original content; targeted Worker lint is run rather than changing Admin examples to silence their reference imports/explicit-any.

## Remaining genuine gaps

No complete continuation fixture pair, mixed daily+weekly Saturday transfer, or original-weekly→approved daily-bank scheduled fixture is included. No provider reference, approved grace deadline or notification-event contract exists in this shared schema. Exact additional file requests are in COMPATIBILITY.md. These are distinct from the already resolved prior blockers.

No production RPC, database migration, backend deployment, UPI activation, transaction, passbook upload, provider change, production preference change or publication was performed. Existing native booking/OTP/heartbeat/payment sources remain unchanged. The isolated APK disables Firebase initialization/services and normal heartbeat/OTA hooks in its temporary build tree only.

## Modified runtime and tests

- src/lib/smartPayoutPhase2.ts — verbatim Admin shared semantic validator.
- src/lib/smartPayoutAdmin.ts — exact-contract validation, pure display projection, session binding and immutable page merging.
- src/lib/smartPayoutFixtures.ts — exact Admin fixture registry and original synthetic lease metadata.
- src/lib/smartPayout.ts — display-only model and monotonic timer, no independent response parser.
- src/pages/SmartPayoutCandidate.tsx — exact flags, missing-contract fallback, fixture-page limitation and clock anchor.
- src/components/payouts/smart/SmartPayoutViews.tsx — original/actual routes, seven categories, membership and safe reasons.
- src/i18n/smartPayoutMessages.ts — en/hi/te labels/reasons/limitations.
- src/hooks/useSmartPayoutVoice.ts — separate attempt/reason guidance.
- Existing smartPayoutAdmin/smartPayout/smartPayoutIsolation/SmartPayoutViews/useSmartPayoutVoice tests updated; authoritative boundary inputs replace invented proposals.
- docs/smart-payout-2-candidate/phase3/* — exact source copies, compatibility, hashes, report, checklist and evidence; candidate architecture rule and roadmap updated.

## GO / NO-GO

**GO:** continued isolated contract adoption and synthetic APK review. **NO-GO:** production adoption, real passbooks, live UPI/payments, migrations or publishing. Hosted historical certification, genuine two-session compatibility, additional exact Admin fixtures and physical Android checks remain explicit gates. No PR/merge/publish is performed by this turn; platform controls remote operations.
