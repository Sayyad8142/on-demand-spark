# Didi Now — consolidated security completion report

16 December 2026. Continuation of 611efd00, preserving later unrelated booking-audit commit 48042073. No mobile/web application was published. No real booking, payment, refund or payout was initiated. No score migration was repeated.

## Outcome

The platform is **not yet at zero confirmed unresolved vulnerabilities**. All work that could be completed with the available write access is prepared/verified below; the remaining cross-app deployments require work inside the owning projects and compatible mobile releases. Both User and Admin projects can be read, but their snapshots are read-only here. One complete ready-to-paste prompt for each is supplied, rather than repeated approval requests.

Fresh scan remains **22 findings: 2 errors, 8 warnings, 12 informational** (previous programme baseline 47; original report 51). No finding was ignored or dismissed. Current security advisories: **185**, down from original 255. Performance baseline for this continuation: **595**, down from 622 after the previously deployed safe index cleanup. These counts are not counts of confirmed vulnerabilities.

## New production corrections

| Protection | Actual status / verification |
|---|---|
| report-missed-booking offer authorization | Deployed. Verified session -> own worker; supplied worker/user IDs ignored. Booking/request identifiers must identify an offer for that worker and match each other. Global legacy own-worker device reports still supported. Malformed requests fail before lookup; nested legacy snapshots supported; credential-shaped metadata removed; generic errors only. Submitted source SHA-256 `069f18b8e9eff4ce6e3988fabdd01598d988280fdf87c359fea6fc3df7923ad4`. Anonymous and forged-token live probes returned 401; zero probe records created. |
| Diagnostic direct-write/read policies (014) | Deployed successfully. The previous OR allowed caller user_id to bypass worker ownership. Now own worker is required; supplied booking/offer must belong to that worker. Reads no longer accept caller user_id on another worker's record. Live policy inspection confirms predicates; isolated fixture proves refusal, own-report compatibility and targeted rollback. Existing rows untouched. |

Previously resolved production protections remain documented: Admin diagnostics/QR-upload authorization, leaderboard identity, missed-booking identity; quiz answers and server scoring; ingestion metadata; active-only FAQs; lesson targets; payout-template confidentiality; 56 fixed function search paths; operational config Admin-only reads; seven direct trigger-execute revocations; safe index cleanup. They were not redeployed/rerun in this continuation.

## Completed source preparation, not a production release

- Finalized User four-reader/own-flat-size compatibility package. Stage A public catalogue/config functions are confirmed live; User still uses direct flats/config readers in inspected e23c47ea. Private flat size uses Firebase verification, not a false Supabase auth.uid customer identity.
- Finalized selected Admin base-table design; operational writer now explicitly filters the singleton by id. Inspected Admin 36ffb72e still carries view/private-config dependencies. Neither conflicting relation is installed live. Do not combine that partial privacy migration with 007B/008B.
- Added tested same-project QR reference parsing and five-minute signed-image helper. External URLs, wrong buckets and traversal refused; null image/text fallback preserved. Full role-authenticated endpoint/client integration is specified in the two handoffs, **not claimed as deployed**. All five historical QR objects and public flag remain unchanged.
- Added isolated server-price guard adapter: fresh submitted components must exactly match an injected EXISTING server calculator; negative slot discounts retained; owner-scoped committed orders returned unchanged without repricing. This is a preparation contract, not a replacement price resolver and not wired into production.

## Remaining genuine risks / release requirements

| Risk | What is missing / why not enforced now |
|---|---|
| Anonymous flats access | Confirmed enumeration including sizes, not resident names/phones. User compatible readers + Firebase own-size endpoint, Admin source merge, approved web/Android/iOS release and safe retirement of old binaries must precede 007B. |
| Whole-row public app_config | Confirmed operational metadata exposure. Same release sequence then 008B; retain startup/pause/maintenance/update systems. |
| Public legacy QR images | Signed Admin/customer readers, compatible writer/Worker Admin preview, native release/retirement gate needed before private bucket/policy transition. No deletion. |
| Paid-base trust boundary / Admin wallet endpoint | Live SQL is service-role-only; no anonymous RPC underpayment demonstrated. Current User source already validates Maid/Bathroom against server tables and preserves committed quotes. Admin customer-wallet-booking passes a client amount without fresh calculator; adding itemized insert fields alone does not solve it. Guard and full integrated correction requirements supplied. Deploying a guessed DB recomputation can break committed prices and customer funds; no such change made. Actual hosted-source and complete transactional verification in owning projects remain required. |
| Remaining operational Edge authorization | Admin-owned dispatch-pending-bookings hosted source/caller-contract reconciliation and synthetic authorized checks unavailable here. Do not deploy obsolete Worker copy or change dispatch. |
| Push ownership integration | repair_worker_push_health is NOT executable by anon or authenticated, verified live. Service handler must derive ownership; cross-user authenticated production-session checks remain with Admin. Not labelled a demonstrated public exploit. |
| Auth/platform settings | Password protection, email expiry and patched Postgres version require dashboard access/plan and safe maintenance/session checks; exact recommendations in DASHBOARD-ACTIONS.md. |

Required User release: current compatible web + Android + iOS. Determine highest store build independently; no version number was invented or uploaded. Oldest-supported physical-device checks and actual Admin/customer/worker sessions are not available here. Worker security-only fixes need no mobile release; previously requested bank-scan/native release remains separate. QR Worker Admin preview must be coordinated before bucket restriction.

## Regression results

- Worker complete sequential suite: **167 files / 1,631 tests passed**, 295.19 seconds. The subsequently added diagnostic policy test passed separately (1 test); do not double-count it in the full-suite figure.
- Diagnostic handler: **9 Deno tests passed**; endpoint Deno check passed.
- User compatibility and existing Maid/Bathroom/committed-price/wallet/refund safety: **185 tests across 15 suites passed** on disposable source merged with the handoff.
- Firebase own-size endpoint: **5 Deno tests passed**.
- Signed QR / paid-price adapter: **9 isolated tests passed**.
- Admin: **2 source contract checks passed**. These are not authenticated Admin UI tests or proof of a deployed Panel release.
- Latest automatic project build check: build OK. No native compilation/device/store checks performed.

Initial User test failures were missing firebase dependency, missing endpoint files and missing existing SQL fixtures in the partial disposable environment. Locked dependencies and complete fixture context fixed them; no application behavior or assertions were loosened. Final User run had zero failures. All monetary values in new adapter tests are synthetic fixtures, not proposed production prices.

## Advisories / false-positive handling

FINDINGS.md lists all 22 current findings and updates the original 51-row tracker without treating omission as resolution. Guarded Admin dynamic SQL has role check, allowlist, quoting and typed casts; no injection demonstrated. Public content/updates/lead insertion are intentional audience behavior, not proof of an exploitable read. Remaining 24 deny-all tables are intentional service-only boundaries; do not add permissive policies. Bulk definer/RLS/extension rewrites would risk protected business paths and were not performed. Aggregate availability materialized view contains community/service/hour totals, not individual worker IDs. Internal/draft artifact audience review remains distinct from published-content access. No security finding was manually hidden.

## Rollback and manual actions

- New endpoint rollback source is captured in rollback/report-missed-booking-index.ts (restore as that function's index in its owning folder, keeping shared auth dependency); 014 rollback restores only previous diagnostic predicates and reopens their weakness. Use only for a demonstrated regression, not normal release.
- 007B/008B rollbacks already exist in security-phase1. Roll back ONLY the affected policy/grants on a live regression, then restore compatible reader version if necessary. Never restore the entire database.
- QR: capture policies and public flag; rollback only those if legitimate signed-image access regresses. Never delete historical objects. Original 002 includes managed-bucket writes and is **not executable via the migration tool**; perform public/private change via Storage tool/dashboard and policy-only change separately after release gates.
- Owner actions: paste the one User prompt and one Admin prompt in their projects; supply actual signed-in read-only session/device checks; approve mobile publishing/retirement after tests; perform documented dashboard security/maintenance settings. No duplicate routine security approval is needed.

## Version control

All changes for this continuation are committed before delivery; current commit is identified in the chat. Earlier local-only commits 5db0e981, 611efd00 and 48042073 were preserved. No fetch, branch switch, merge, push or unrelated overwrite was performed; repository synchronization is platform-owned here. No PR tool is available in this environment. Commit does not publish an app.
