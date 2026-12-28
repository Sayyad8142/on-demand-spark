# Worker Cashfree RPD contract alignment — 28 December 2026

## Result

Worker source is prepared for the **exact Admin `81b11aed` Cashfree Secure ID sandbox contract**, retaining Worker `567f7f39` and its manual-registration changes as ancestors of the inspected `dac21abb` base. Nothing was deployed; no APK, genuine transaction, beneficiary, dispatch resumption or backend was created.

**This is not live Cashfree bank verification.** Admin81 only implements `cashfree_secure_id_sandbox`; its confirmed candidates are explicitly non-registrable. Claiming genuine Cashfree registration support or enabling live Cashfree would contradict this exact contract. Phase 1 manual/passbook onboarding remains independent of either provider's merchant activation.

## Exact source provenance and coordination

The latest readable Admin snapshot is `14d15a98`, which contains Admin81's preserved Cashfree manifest. All **21 manifest files** match their recorded SHA-256 values, including verification/onboarding handlers, provider modules and SQL dependencies. Unchanged handler/module copies are under `admin81-source/`; `ADMIN81-MANIFEST.json` records provenance. This is exact-file verification, not a checkout of Admin's historical Git revision. Cross-project access is read-only; no changes were made to Admin.

## Contract now consumed

| Operation | Exact behavior |
| --- | --- |
| OTP draft | Existing authenticated `worker-bank-onboarding` prepare/current unchanged; identity derives from the verified session, not a Worker-supplied ID. |
| Manual/passbook | Existing save_manual → confirm_manual → complete with exactly one manual_candidate_id; leading zeros, mismatch validation, local scan and masked review preserved. |
| Cashfree discovery | Same `worker-bank-verification` endpoint; `current` with provider=`cashfree_secure_id_sandbox`. Require exact rpd-onboarding-ready-v1 plus boolean verification_ready=true; sandbox is labelled explicitly. |
| Provider selection | Separate OFF-by-default test opt-in permits Cashfree discovery; server readiness decides availability. Existing manual-only mode cannot accidentally enable RazorpayX. A definitive empty Cashfree-unready reply can discover RazorpayX only in the pre-existing approved isolated mode; errors, unknown results or an existing session never cause automatic fallback. |
| Cashfree create | Exact provider, action, request_id, consent_version=rpd-consent-v1 and consent=true. No worker ID or reconstructed payment data. Cashfree-specific sandbox consent; production consent approval remains outstanding. |
| Status/confirm | Same provider/session ID, bounded reconciliation, no provider switch. Cashfree has no retry action; Worker offers none. |
| UPI/web | Exact returned PhonePe/Google Pay/Paytm links with existing native launcher; server QR bytes only. Optional web_url limited to HTTPS verification-test.cashfree.com without embedded credentials. Expired links are non-actionable. |
| Evidence | Verification state, intent expiry, payment observed/unknown and evidence-based refund remain separate. Bank success never implies refund; app return never implies success. |
| Bank labels | Cashfree's IFSC-derived bank descriptor is labelled as a descriptor, not an officially verified bank name. |
| Registration | Cashfree provider, sandbox=true, sandbox_bank_not_registrable=true, or simulated=true cannot authorize real registration. Masked confirmed sandbox details stay in Step 2; manual/passbook remains available. Signup rechecks the exact bank session/provider before completion. |

## Files changed

Bank verification parser/transport/flow, shared verification panel, signup's final status check, synthetic review scenarios, English/Hindi/Telugu verification messages, registration evidence guards and focused tests. OTP screens, authentication wiring, bank fields/scanner/forms, native launcher, booking/cancellation code and payout readers were not redesigned or changed. `PRESERVED-SOURCE.json` records selected byte-identical sources against dac21abb. No financial schema or financial records were changed.

Local configuration stays OFF by default. `VITE_CASHFREE_RPD_SANDBOX=approved_sandbox` is a separate test opt-in, not server authorization. It needs an already approved onboarding target. Do not set it now or deploy this source without approval. The manual-only option remains `VITE_MANUAL_BANK_ONBOARDING=approved` for the exact existing Didi Now6 origin; actual acceptance still depends on Admin authorization and installation. No new target, credentials, public payment host or provider controls were added.

## Checks completed

- **176 affected tests / 10 suites passed**; includes **47 new Cashfree checks** (29 parser/transport/guards, 7 UI/localization, 11 exact-Admin integration checks). Completed 3,030 regressions were not rerun.
- Exact Admin81 handler tests use real local bank encryption and synthetic database/provider boundaries. They prove manual and passbook completion with RPD OFF, Cashfree readiness/intent/status/confirmation, no-bank refusal, no Cashfree retry and sandbox registration denial. They do not certify hosted SQL or actual provider behavior.
- Running app: desktop 1280×1800 and mobile 360×800, Cashfree consent, provider QR, separate payment/refund evidence, masked confirmation, real-registration denial, all three languages, and unavailable Cashfree → valid manual entry → simulated registration. Leading zeros and mismatch disabled-save checked; no horizontal overflow or runtime errors observed.
- Build/typecheck OK. Focused lint: zero errors, one pre-existing useEffect dependency warning in the unchanged payout-readiness section.
- Independent review: **0 critical / 0 high**.

## Remaining blockers and Admin handoff

1. **Installation and privacy cutover:** approved installation of exact Admin dependencies/handlers on the existing backend, legacy bank-reader/writer/export security cutover, complete installed-trigger/beneficiary containment and hosted acceptance remain unverified. The prior Phase 1 security hold is not resolved by this Worker change. No completed audit was repeated.
2. **Cashfree sandbox service readiness:** Admin's latest report says live private objects/endpoints are absent and provider/proxy acceptance is not certified. Those are Admin snapshot findings, not fresh live checks in this turn. Admin must verify its rotated HTTPS proxy, Secure ID test credentials, exact actor/private controls and signed callbacks using its approved payment-free mechanisms.
3. **Live Cashfree contract:** Admin81 exposes only sandbox provider and prohibits its bank application. A separately approved live provider contract, genuine readiness, consent and provider evidence are required before Cashfree can complete real registration. Do not change the sandbox identifier or remove sandbox flags to fake this.
4. **Physical/provider certification:** actual Android installed-app launching, returning from PhonePe/Google Pay/Paytm, actual provider QR, bank retrieval and refund evidence have not been checked. They require approved installation/device tests; genuine transactions remain separately approval-gated.
5. **Provider-specific statuses:** exact Admin81 maps Cashfree EXPIRED to state=failed plus intent_expired. Worker shows expiry separately and does not invent a new success/failure/refund verdict. A richer provider terminal reason would require an additive Admin contract.

Owner actions are limited to approving the eventual exact installation package after Admin's engineering/security gates pass, privately supplying/confirming unavailable provider/proxy/signing configuration in the approved settings, and approving the device/provider test scope. No merchant activation is required for manual/passbook Phase 1. No deployment, APK or genuine payment is authorized by this report.
