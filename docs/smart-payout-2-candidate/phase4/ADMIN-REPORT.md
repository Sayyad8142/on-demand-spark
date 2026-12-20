# Smart Payout 2.0 — Phase 3 verification and restored-copy readiness

20 December 2026. Admin base `86b133de`, Worker inspected **cccf5462**. No migrations installed, functions deployed, providers contacted for transactions, settings changed, holds released, payouts initiated, schedulers activated or applications published. The phase is isolated verification and handoff, not production authorization.

## Result

**GO for isolated package review and Worker candidate adoption testing. NO-GO for joint hosted adoption, either production payout plan or full-production performance certification.** The single authoritative response is `smart-payout-worker-v2`; approved policy is `smart_booking_v2`. No new payout architecture/version was created.

The latest Worker still consumes its earlier proposed envelope (`worker-smart-payout-v2.1` into `smart-payout-proposal-v1`). Direct v2 compatibility fails as expected. A supplied transport-free adoption overlay passes shared fixtures, session/lease/pagination and exact membership checks without discarding the seven financial categories. It was not installed in the Worker project. Its UI must adopt v2 directly, not silently accept both financial APIs.

## Verification evidence

- **83 selected-schema native PostgreSQL checks:** nine requested upgrade cases, contiguous atomic progression, original canonical claim/attempt, balance reservation, duplicate prevention, pending approval, unknown/paid/return handling, original membership and destination retention, protected ₹911/₹7,681, restart, synthetic two-account isolation and permission-preserving rollback.
- **29 new Phase 3 contract tests; 64 combined Phase 2/3 tests.** Original Phase 2 fixtures unchanged. Exact cccf5462 adapter rejection and proposed adoption adapter acceptance are separately tested. Native SQL output uses the same strict definition.
- Full offline Admin suite: **131 files / 1,227 tests passed**; the final contract-output regression and fresh 64-test fixture check passed.
- Latest platform build entry: build OK. Independent review: no retained functional/security findings; explicit-any lint diagnostics remain in offline fixtures/reference material, not claimed lint-clean.
- **19 labelled active synthetic UI fixtures**, plus grace and 14 notification-event preview sidecars. No hosted feature activation or message delivery. No new browser/device verification was performed because live presentation code was not changed; previous Admin screenshots in Phase 2 remain dated synthetic evidence, not fresh authenticated checks.

The Phase 2 runner had a nondeterministic synthetic UUID selection that could accidentally claim booking 3 before its unsent-booking-3 assertion. The Phase 3 wrapper pins that approval test to booking 1; the original Phase 2 package remains unchanged. All nine independent upgrade scenarios check their own immutable original classification/membership.

## All requested bank upgrades

| Case | Verified isolated behavior |
|---|---|
| Unsent instant UPI | Original instant classification preserved; daily-bank settlement route |
| Unsent daily UPI | Original daily classification preserved; daily-bank settlement route |
| Unsent weekly UPI | Original weekly classification preserved; daily-bank settlement route |
| Safely superseded unclaimed preparation | Original transfer/binding/membership retained, allocation inactive, superseded rather than deleted/failed |
| Claimed UPI | Original destination/membership active and unchanged; no reroute |
| Pending provider approval | Same protected original, no new payment/countdown |
| Unknown outcome | Original remains protected, no retry/reroute based on timeout |
| Returned payment | Original remains protected until separate verified recovery; no automatic upgrade release |
| Owner-settled obligation | Closed/owner-settled, never ordinary settlement or bank allocation |

`evidence/upgrade-matrix.json` and `native-results.json` are synthetic, not a real worker/provider finality report. Original classification includes amount/ordinal/booking/earning/policy identity; destination binding and exact payment membership survive upgrades.

## Canonical destination integration status

**Partially implemented / isolated verification only.** The Phase 2 bridge matches an existing canonical payout and exact items, then commits the captured canonical claim/attempt plus reservation atomically. It never creates an independent live sender. The production public claim/settings/scheduler/Cashfree sender were not edited.

**Still blocked:** matching the candidate destination version/reference against the actual restored `worker_payout_destinations` snapshot and existing Cashfree authorizer/preparation flow end-to-end. The selected-schema harness stubs dependent public guards/tables; it cannot establish complete canonical destination equivalence or production-safe historical source enrollment. Immutable candidate destination tests do not fill that gap. Direct candidate UPI claim remains disabled.

## Reconciliation

₹911 stays owner-settled and outside ordinary retry/settlement. ₹7,681 stays historical reconciliation pending. No hold release or production repair.

The missing earning's current evidence is price ₹99, non-demo completed maid booking, paid wallet, no earning/payout and a completion-time `worker_earnings_check` failure. A separately linked wallet debit is **₹124**. Current community commission is 5% but no historical saved fee snapshot was retrieved. Today's core would calculate ₹95 from ₹99/5%/no tip, **not a certified payable amount**. Original checkout/price-change/commission/refund/attempt/provider evidence must resolve the ₹25 discrepancy and historical net earning. No payable amount was fabricated; booking remains outside certified progression until its obligation is proven.

Detailed original evidence and bank/provider checklist: `RECONCILIATION.md`.

## Performance and restoration

Final synthetic completion p95/p99 (milliseconds): baseline **0.017 / 0.04503**, candidate **0.011 / 0.031**, candidate with locked independent obligation table **0.010 / 0.02704**. These are 500 simple synthetic table-update samples on PostgreSQL 18.7, not actual booking completion. Smaller numbers do not prove a production speedup or compliance with the approved latency budget.

No fresh full private restore, actual production lifecycle, production-sized throughput/latency, hosted old/new Worker sessions or physical-device test was available. `RESTORED-COPY.md` provides precise owner steps and **pre-start** denial of all external payments/beneficiaries/webhooks/notifications/jobs. Stop at this owner-controlled gate; no uncontrolled production data was copied.

## Separate rollout/cost/security results

Plan A: daily Cashfree NEFT plus accepted-bank/passbook and Worker UI can eventually proceed independently of IDFC UPI approval, but only after its own restoration, canonical integration, private-document, compatibility, transition-rights and installation/activation approvals. Existing Cashfree operations remain unchanged.

Plan B: instant/daily/weekly RazorpayX UPI additionally needs bank/provider limits, approval workflow, funds, static egress and separate activation. Pending approval is never instant credited money. Same-Saturday consolidation remains owner-permission-dependent.

Fixed-egress proposal: single authenticated narrow static-IP relay **$7–12/month**, optional two-node **$14–24/month** plus tax/overages/operations/journal capacity. Both preserve canonical claims, durable shared replay evidence and provider reconciliation. No purchase/deployment is approved; actual account settings and sufficiency remain unverified. Full details and official sources: `STATIC-IP-RELAY.md` and `ROLLOUT-PLANS.md`.

## Remaining owner actions

1. Arrange fresh private backup and owner-controlled **pre-isolated** restored environment; share only redacted evidence/hashes, not files or secrets in chat.
2. Adopt/rehearse the supplied exact v2 definition/adapter in the Worker candidate; verify genuine two-account/old-new behavior and all seven financial categories.
3. Provide original bank/provider/checkout/commission/owner-settlement evidence privately for historic certification, ₹7,681 and the missing earning; ₹911 is not releasable by this process.
4. Review grace/reminders, retention/deletion, same-Saturday permission, launch date/cohort and static-IP purchase independently; no values assumed approved.
5. Provide approved bank/provider per-transfer/daily/monthly counts/amounts, external usage/funding, fees and approval requirements. Requested 150/day and 3,000/month are not bank-approved evidence.
6. Authorize only a separately reviewed installation/activation when all relevant Plan A or Plan B gates pass. This turn does not request or perform production execution.

## Component GO/NO-GO

| Component | Status |
|---|---|
| Single shared v2 spec/schema/self-contained fixtures | GO for review; unchanged contract |
| Current cccf5462 Worker adapter with final v2 | NO-GO; direct mismatch demonstrated |
| Proposed candidate-only adoption overlay | GO for isolated tests; not adopted/hosted |
| Nine immutable-classification upgrade cases | GO in selected-schema rehearsal only |
| Complete canonical destination/authorizer integration | NO-GO until restored-schema evidence |
| Historical financial certification/repair | NO-GO; evidence incomplete; holds retained |
| Actual full restored booking/performance test | NO-GO / not run; owner environment gate |
| Plan A Cashfree | NO-GO for production; independent of UPI approval in principle |
| Plan B RazorpayX UPI | NO-GO; bank/security/egress/approval gates |
| Grace/notice/retention/Saturday proposals | Inactive, owner decision required |
| Static relay architecture | GO for design review only; purchase/deployment NO-GO |

GitHub fetch/branch/PR operations are controlled by the platform in this session; no pull request, merge, remote synchronization or publication is claimed. The local request commit records the preparation only.