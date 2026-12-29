# Registered-worker BulkPe integration — 29 December 2026

## Result

Worker integration and synthetic testing are complete. Production creation and confirmation are disabled in source (`BULKPE_PRODUCTION_ENABLED=false`). No backend installation, deployment, activation, APK generation, genuine UPI launch, payment, refund, beneficiary or payout was performed.

The registered-worker Bank Account Details screen now includes “Verify Bank Account — ₹1” beside the unchanged manual/passbook experience. While disabled it explains that verification is unavailable and retains the existing secure-bank capability requirements. It never becomes a registration or booking gate. Cashfree payout, registration, booking and scanner logic are unchanged.

## Exact Admin coordination

Authoritative source: Didi Now Dashboard read-only snapshot `cb790c56`, `docs/bulkpe-worker-verification-20261229/WORKER-INTEGRATION.md`. Its exact `worker-bulkpe-rpd-v1` handoff is preserved as `ADMIN-CONTRACT.md`, SHA-256 `3401b1fbceddc94aeedeb1b91853ff7b6307958c67be60639051bb6bf7371be0`. The specifically named uploaded file was not present in mounted uploads; the exact versioned Admin handoff was obtained directly from Admin instead.

Only `worker-bank-verification` is called, with the existing authenticated session. Current/create/confirm bodies follow the handoff exactly, with no worker ID, provider key, raw bank details, alternate financial API or fallback provider. The transport pins the original session token and discards late responses after account changes.

Confirmation sends only the server request UUID and `confirm_bank:true`. The Admin handler's canonical encrypted bank writer performs the save and version/restriction checks; Worker does not copy masked numbers into manual submission. The handler returns a minimal confirmed view without capability/consent fields, so Worker then retrieves `current` and validates that complete authoritative response before declaring success. No competing endpoint or backend package was installed here.

## Worker behavior

- Unchecked consent, faithful English/Hindi/Telugu explanation, deliberate Create only; no automatic create from render, reconnect, polling or resume.
- Exact ₹1 `upi://pay` link validation and user-tap-only launch through the existing native UPI chooser. The URI is never modified. Payment launch/return is not proof of success.
- Single-flight creation with a sticky uncertainty latch; refresh current rather than replaying Create. Durable cross-restart request ownership remains Admin's responsibility.
- A request-ID-only, account-scoped session marker prevents the app from opening the same request again after activity recreation. No bank values, payment link or financial eligibility counters are persisted. If marker storage is unavailable, launch is refused.
- Link hidden at the internal authorization boundary; no replacement request, expiry reset or refund promise. This does not cancel a provider link or guarantee that a user cannot pay an already-issued link outside the app.
- At most 60 automatic status reads per screen/account scope, foreground only, with manual refresh and resume-current recovery. No polling-driven payment or confirmation.
- Strict masked candidate results, actual fees/GST/credit amounts only, unknowns shown as Unknown, explicit suffix/bank-code confirmation, secure server save and existing bank/payout read refresh.
- Uncertain, expired, disabled and error states do not claim verification, bank saving, payment or refund. Synthetic/sandbox-tagged or full-bank responses are rejected; only isolated network-disabled review adapters use fictional fixtures.
- No custom refund mechanism. Provider-required reversals remain provider-owned, and bank confirmation does not initiate a payout or prove Cashfree execution readiness.

## Verification

112 affected tests passed across 9 suites, covering the new state parser/flow, session-pinned transport, registered-worker screen, UPI launching, manual-bank security, registration alternatives and passbook field handling. The registered-worker screen suite was rerun after its final type-only fixture cleanup: 5/5 passed.

Coverage includes exact request bodies, consent, duplicate/concurrent Create, unknown/timeout without replacement, replay recovery, disabled production mutations, masked and malformed responses, explicit confirmation, bank conflict, zero-credit/unknown charges, internal-window cutoff, launch-once/recreation, account switching, finite polling and background pause. No completed full regression or provider connectivity audit was repeated.

Python Playwright passed desktop 1280×1800 and small-screen 360×800 synthetic journeys in English/Hindi/Telugu: consent disabled until checked, masked results, explicit confirmed save, no horizontal overflow, no page errors and no outbound financial requests. Disabled-backend checks verified no consent/create controls. Browser review uses the existing offline review boot, not a production bypass.

Latest platform compilation: build OK. Focused lint for new integration and registered-worker bank screen/tests: zero errors and zero warnings. The pre-existing general BankVerificationReview controls have three unchanged exhaustive-dependency warnings; they were not redesigned. React Router's existing future-version advisory appears in screen tests, not as a failure.

## Remaining activation gates

Admin's source explicitly states NOT installed or activated. Before a live release, Admin must install the exact compatible backend only after:

1. BulkPe eligibility for registered-worker RPD, applicable charges/reversal behavior and provider requirements are confirmed.
2. The encrypted bank reader/writer and historical-destination cutover is complete; ordinary roles cannot read raw bank columns; key recovery evidence exists.
3. Hosted canonical writer and all bank-save triggers are proven free of premature beneficiary/payout/refund side effects, with bank-version/restriction protection intact.
4. Worker callback routing is coordinated without replacing the existing Admin pilot callback; independent provider reconciliation and containment remain available.
5. Physical Android tests confirm real UPI chooser/return, activity recreation, account switching, camera/gallery alternatives and masked confirmation. Browser and mocked-native tests are not device certification.

After those gates, a compatible controlled release must change both Admin enablement and the Worker production gate. No flag/environment setting can enable this Worker candidate accidentally. No further approval for synthetic work is needed; production activation is deliberately not claimed.

## Containment

Keep Worker creation/confirmation OFF and Admin enablement OFF. Preserve server request claims, IDs, provider references, encrypted candidates, key versions, current bank versions and historical transactions. Never reset expired/unknown requests, undo confirmed banks, invent refunds or reroute payouts. Read-only current/reconciliation and manual bank entry use the existing authenticated contracts when installed.

Version metadata remains 10.0.20 (120); no new signed Android installation artifact was produced.