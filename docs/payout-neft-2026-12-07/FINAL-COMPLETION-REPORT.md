# Didi Now — final payout completion report

7 December 2026. Worker App implementation and read-only production audit. No payments, retries, held-earnings releases, settings changes, store publication or production deployments were performed.

## 1. Worker App issues fixed

- Payout events cannot enter booking alerts, ringtones or OTP alarms. Native delivery checks the logged-in worker through authenticated `_my_worker_id`; auth UID/phone/local worker-ID guesses do not authorize a payout alert.
- Added finite expiry from backend event timestamps, explicit expiry and retry times; daily alerts expire at their indicated 8 PM IST batch. Missing timestamps keep older FCM TTL compatibility.
- One success category covers PAYOUT_SUCCESS, DAILY_SUCCESS and PAYOUT_RECOVERED. Per-attempt lifecycle dedupe, attempt/state ordering and final-success guards reject repeated or older states.
- Account-only DAILY_SCHEDULED/BANK_REGISTERED events work without a payout ID. Notifications are marked only after successful display. Logout removes only payout notices. Ordinary notification updates never launch a booking overlay.
- Native foreground receipt and resume now refresh payout reads. Removed the extra realtime success toast. Bank saves, notices and manual refresh use one complete refresh list, including payout details, readiness and booking mappings.
- Paginated history remains available when the compact info API succeeds; the former 20-item dead end is removed. Both history APIs preserve actual/requested transfer methods, confirmed cash, UTR and retry timing. Historical methods never use today's NEFT setting.
- Booking payout metadata beyond the compact reply is retrieved through exact booking/payout IDs and own-worker cursors. Consolidated bookings share one status. No amount/date matching is used; repeated booking IDs are removed.
- Completed-booking earnings no longer fall back to recalculation from today's commission. Incomplete full-history reads fail rather than report partial totals. Previous-account rows and late reads are suppressed.
- Current V2 readiness, counters and schedule cannot be overridden by an older summary. V2 cards render even if the older summary fails; today's summary totals remain a separate server response, never calculated locally.
- Bank-registration/provider/wallet failures are explained without exposing technical codes or telling workers to replace valid bank details. No work restriction is introduced.
- Preserved compact cards/progress bars and bank-credit caveats; fixed narrow-screen text wrapping and added missing daily NEFT/IMPS expectation translations.

## 2. Live backend and configuration verification

Verified deployed SQL definitions, grants, RLS, indexes and aggregate records through read-only queries. A real authenticated worker response was **not** available: this externally managed Supabase project cannot mint a test worker session here. Screen checks used isolated mocked network replies, not production financial flows.

- `get_my_payout_info_v1`: contract version 1, revision 4; per-payout fields are merged through `_payout_item_transfer_fields`. History uses the same method/retry fields.
- `admin_private.payout_v2_status`: NEFT programme display; internal `cashfree_imps_fresh` remains accounting identity, never treated as a method.
- Cashfree bank execution/automatic programme: ON; provider fallback: OFF. Configured transfer method: `neft`; instant limit: 10; daily settlement: `20:00:00` IST; cutoff: `2026-12-03T20:51:59Z`.
- `failed_retry_auto_enabled=false`; hybrid `auto_retry_enabled=false`; legacy `retry-failed-payouts-every-10min` job inactive. No switch was changed.
- Daily send job: `30 14 * * *` UTC (8 PM IST). The older hybrid preparation setting still says 7 PM; it must not be presented as today's settlement time.
- UPI live execution and RazorpayX execution are disabled; bank details do not gate dispatch/work. These settings were preserved.
- Live success enqueue now sends one PAYOUT_SUCCESS, using recovery wording when applicable; PAYOUT_RECOVERED is audit-only. Live enqueue adds event time/payout status and suppresses stale non-success alerts after Paid.
- Admin source snapshot `503c5a4b` sends data-only FCM, forwards payout fields and uses payout TTL/collapse. This is source verification, not proof of the exact hosted sender revision or a physical background/terminated-device delivery test.
- Three recorded IMPS requests on 7 Dec occurred between 02:40 and 11:56 UTC. They remain historical IMPS; there are no later recorded transfer attempts proving a new NEFT payment. No real transfer was initiated for verification.

## 3. Backend corrections prepared, not deployed

`final-backend-staged/` contains the reviewed sender/helper, isolated dependencies, SQL corrections and original-definition rollback files:

1. Enforce NEFT-only on new Cashfree requests, refusing explicit IMPS/UPI rather than silently rerouting. Current source still permits explicit IMPS; the production setting alone selects NEFT.
2. Make the existing send preflight return NEFT instead of its hardcoded IMPS field, with a configuration guard.
3. Reject invalid/non-finite/negative/fractional wallet inputs in the existing balance check. Preserve existing configured fees; never guess NEFT charges.
4. Fix notification-only success milestones that still include RazorpayX successes, matching fresh confirmed Cashfree counts without changing financial eligibility or resetting counters.
5. Correct the staged sender's absent-provider-check handling exposed by its Deno check.

No database backup/PITR management or restore evidence is available through this workspace. Function source/rollback copies are not a recoverable financial database backup. Deployment is withheld under the owner's explicit safety condition. No Admin-owned function was copied into an automatically deployed directory, and no other project was modified.

## 4. Financial and security verification

- Current configured expense is transfer amount plus ₹6 and 18% GST on that fee (₹1.08), totalling ₹7.08 configured fee/GST. This is **not confirmation of the actual NEFT provider charge**; Cashfree must confirm the contract and available-balance/pending-transfer semantics. No worker earnings or commission changed.
- Latest stored Cashfree snapshot: ₹6,060.68 available, ₹0 in-flight, at 13:00:04 UTC on 7 Dec. This is historical snapshot data, not a fresh provider-wallet reading.
- All audited financial tables have RLS. Own-worker readers resolve the session worker. Claim, confirmed-failure evidence and provider status writers are not executable by anon/ordinary authenticated users; reviewed Admin entry points check server Admin roles.
- Unique booking earnings, active earning allocation, payout/attempt and idempotency keys are present. Live duplicate booking earnings: **0**; double active allocations: **0**.
- Claim/provider writers use row/worker/advisory locks; retries require confirmed failed/not-paid evidence for earlier attempts. Provider reference/event pairing and terminal status protections were reviewed. True parallel database/provider races were not run.
- Reviewed safer hold rules distinguish unresolved transfers from ordinary tracked in-flight transfers; no automatic retry or held release was invoked. Global wallet preflight/reservation concurrency still requires isolated Admin/Cashfree confirmation before claiming financial end-to-end readiness.
- The database linter returned 240 advisories across the shared project. Payout RLS-without-policy tables are intentional service-only storage, not open access; authenticated security-definer notices were reviewed against role/session checks. Unrelated findings were not changed. This is scoped verification, not a guarantee that every shared-project vulnerability has been eliminated.

## 5. Outstanding worker payments

Read-only canonical `worker_earnings` snapshot for the fresh Cashfree programme:

| State | Booking earnings | Amount |
|---|---:|---:|
| Awaiting payout | 6 | ₹950 |
| Failed | 8 | ₹1,384 |
| Held | 1 | ₹265 |
| **Fresh unpaid total** | **15** | **₹2,599** |

Older programme earnings also contain ₹80,714 across 428 non-paid/non-reversed rows. These are historical accounting rows, **not a verified collectible/payable balance**: cash closeouts, consolidated source records and historical cutoff rules must be reconciled by exact IDs. They must not be re-paid or released merely because a legacy row is still non-paid. Raw payout-table totals were not added to earnings (that would risk double counting).

## 6. Tests and build checks

- Focused Worker payout tests: 100 passed before the final additional isolation/history/hold regressions.
- Full Worker regression: result recorded after completion below.
- Android Java 21: 20 notification rule tests passed, including new event expiry, account isolation, daily account-only alerts, attempt ordering and success-category parity. This is JVM testing, not a full Kotlin/Gradle APK build.
- Staged backend: 2 Deno tests passed (NEFT-only requests; wallet boundary/invalid inputs); complete staged sender `deno check` passed after fixing absent-check narrowing. Tests made no payment calls.
- Actual Earnings UI: 18 isolated combinations (393/1280px × English/Hindi/Telugu × 0/9/10 successful counters); no horizontal overflow/runtime errors. Mocked processing-to-Paid refresh and historical IMPS/UTR readback verified. Real eligibility, Closing OTP and provider settlement were not exercised.
- Latest automatic Worker app checks: build OK. A fresh manual production bundle command was not run in this managed environment; do not treat this as a newly packaged native release.

## 7. Deployment and release verdict

**Worker payout corrections are implemented; production financial/store release remains NO-GO pending external safety gates.**

- Recoverable Supabase backup/restore access and an isolated real-database concurrency rehearsal before staged backend deployment.
- Cashfree confirmation of NEFT charges, balance reservation semantics and provider-confirmed recovery; real payment/retry/held-release authorization remains separate.
- Android SDK/full Kotlin build, signing on the owner's MacBook, current Play upload-code confirmation and physical foreground/background/terminated-app payout tests. Current source remains Android 10.0.07 / 107; this task did not publish it.
- No iOS native target/Xcode is available in this repository/workspace. No iOS release claim is made.
- Real worker authenticated screen/API readback and hosted sender revision/device delivery verification.

Git implementation/report revision is provided in the accompanying completion message. Prior payout commits reviewed: `49a78213`, `b670c358`, `491fe0a6`; Admin source reviewed: `503c5a4b`. Nothing was merged/pushed/published/deployed to production by this task.