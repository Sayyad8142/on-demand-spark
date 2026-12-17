# Controlled production installation — 17 December 2026

## Status
Installed successfully through the migration tool at approximately 21:45 UTC, with the exact approved SQL. Installation is complete; release is **NO-GO** pending genuine two-worker and physical Android verification. Do not confuse successful installation with successful authenticated end-to-end verification.

- Generated migration: `supabase/migrations/20261217214508_818e47a6-398d-42a6-9f91-b9f341796570.sql`.
- SHA-256 of both approved file and installed migration: `7ee50bedcef625ada24e713da90d7023749db2b6c3fdbcf2de6897b6a0d989dc`.
- Installed function definition MD5: `71bc0c798245a6e9f0d1e85e80474899`.
- Only the new function was created. Existing four dependency definition fingerprints and ACLs exactly match PREINSTALLATION.md.
- Rollback remains `../ROLLBACK.sql`, removing only the new RPC. No rollback executed: no functional/security defect was demonstrated; unavailable authorized sessions are a verification blocker, not a failed earnings result.

## Access checks
Live PostgREST request with the publishable key and no user token: HTTP 401, SQL code 42501, permission denied, no worker data. Malformed test token: HTTP 401 PGRST301, no worker data. Catalog grants confirm anon cannot execute and authenticated can execute. The pre-existing service-role grant remains, but the function still requires auth.uid and a uniquely linked worker through the existing board.

The supported preview authentication tool explicitly refused token minting for this user-managed Supabase project. No genuine worker sessions could be obtained, and no production worker tokens/identities were forged or auth rows edited. Synthetic browser auth exists only in intercepted local test fixtures. A direct read tool call was denied because its restricted audit role lacks execution; this is expected, not a worker RPC failure. Authenticated nonworker refusal and two real community sessions remain untested live (covered offline).

## Security warning review
The migration advisor added warning 0029 because authenticated users can call a definer function. Supabase's published database-linter guidance explicitly distinguishes intentional elevated reads from accidental exposure. This is intentional: peers cannot directly read the private earnings ledger, and the approved query returns only community-scoped aggregate/public card fields.

Reviewed guards: fixed public search path; stable read-only body; no arguments or dynamic SQL; null auth rejection; existing exactly-one-worker session mapping; assigned-community pool inherited from the protected Admin board; PUBLIC/anon revoked; only required totals/card fields; no bank information, individual earnings rows or payout IDs.

The warning remains visible as an intentional design warning, not a cleared finding. Changing to invoker would break the approved private-ledger read; revoking authenticated would disable the feature. No unapproved change was made to hide the warning. Final advisor result: 190 findings, 189 pre-existing and this intentional one. The unrelated existing findings were not modified.

## Live authoritative ledger audit (not RPC reconciliation)
At 21:46:35 UTC / 03:16:35 IST on **18 December**, server calendar boundaries were:
- Day: 17 December 18:30 UTC = 18 December 00:00 IST.
- Week: 13 December 18:30 UTC = Monday 14 December 00:00 IST.
- Month: 30 November 18:30 UTC = 1 December 00:00 IST.

Across production (not a community-scoped response), eligible recorded totals: Today ₹0, Week ₹2,291, Month ₹13,399; completed jobs today 0. 82 eligible ledger rows in the queried window; 7 workers with positive monthly earnings. Status counts: paid 74, failed 4, prepared 1, settled_offline 3. Failed/prepared remain earnings irrespective of settlement. No duplicate ledger booking IDs or nonpositive ledger entries. One completed booking in the window lacks a matching ledger row: count as a job, invent no earnings. No reversed rows in-window and no positive monthly tie groups existed at this snapshot.

Independent read-only pool calculation for two existing uniquely linked workers with disjoint assigned communities (no names or IDs retained):
| Audit subject | Pool size | Outside permitted overlap | Today | Week | Month | Jobs today | Weekly rank | Monthly rank |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Community A | 37 | 0 | ₹0 | ₹470 | ₹3,280 | 0 | 3 | 1 |
| Community B | 5 | 0 | ₹0 | ₹0 | ₹0 | 0 | Unranked | Unranked |

All 37 and 5 pool workers had zero Today earnings. Zero workers must remain unranked/no medal. These are independent source totals and pool checks, **not calls authenticated as those workers**. Exact installed RPC vs ledger equality, real own-card values and cross-community refusal cannot be certified without actual authorized sessions.

## Calculation and business independence
Use recorded worker_earnings.earning_inr joined on both booking and worker, completed non-demo bookings, positive/valid entries, every allowed ledger state except reversed. Capture one server now; IST day/Monday-first week/calendar month. The unique booking key prevents payout-attempt duplication. Completed jobs need no ledger row. No current commission, price or settlement-date recomputation.

Scoring, badges, Top Workers, dispatch, priority, booking completion, OTP and payout code/functions were not changed by this installation. Existing definition fingerprints match before/after. No financial records, bookings, beneficiaries, workers or auth accounts were created or changed. No publication, Edge deployment, mandatory update or unrelated schema installation.

## Android and screenshots
Prepared debug APK remains 10.0.10 / 110. SHA-256 `2d14c5f0cce3838784552cc7151461f006708e158c9d5781e82db8aefae6f0ba`; packaged JavaScript contains the live RPC name and earnings period control. No configuration change is required for it to call the now-installed endpoint after real sign-in.

ADB lists no devices. Physical screen loading, live totals, switching, refresh, offline recovery, background/resume and en/hi/te on a phone are **NOT TESTED**. Asset/compilation or simulated callbacks are not physical certification.

Before/after screenshots remain synthetic, clearly marked in the original verification report; they are not evidence of live financial reconciliation. Real-session screenshots are blocked by the same sign-in limitation.

## Remaining release gates
1. Use two owner-authorized worker sessions from disjoint communities on the running current app; compare every returned total/job count to the ledger at the response updatedAt. Verify own card, filters, privacy, unauthorized authenticated nonworker and error handling.
2. Use a spare authorized Android phone with the prepared test APK, not a production worker uninstall; verify live loading, filters, all languages, connectivity recovery and background/resume. Refresh after only a genuine already-authorized completed booking; never manufacture financial records.
3. Retain no-medal zero behavior; exercise positive ties offline unless natural live ties appear. Approve signing/release separately after all gates pass.
4. If a genuine RPC mismatch/privacy failure occurs, run only the prepared DROP FUNCTION rollback through the migration tool and stop.

Fresh browser checks passed for Today/Weekly/Monthly, all amounts, en/hi/te at 360px and 320px without overflow, zero-medal protection, unchanged Top Workers rank and one initial aggregate across period switches. A separate retry adds one aggregate after offline recovery: offline hides stale amounts and shows unavailable; reconnect plus Retry restores the cards. All these browser checks use intercepted synthetic network fixtures, not actual authorized live sessions.

## Final verification results
- Fresh full regression: **213 files / 2,001 tests passed**, 185.36 seconds.
- Fresh platform type check: **build OK** after generated types and final source/report updates.
- Fresh production build passed; existing chunk-size/import warnings are nonblocking.
- Fresh Android sync and permission-bundle verification passed; **108/108** dist files match native asset sources. The APK contains **107** packaged dist files, all matching; the .gitkeep source marker is intentionally omitted by Android packaging.
- Fresh Gradle testDebugUnitTest and assembleDebug passed: **21 suites / 160 native tests**, zero failures/errors. Current compiled APK is byte-identical to the prepared test APK (56,699,624 bytes and the SHA above).
- Fresh browser synthetic fixtures: 1280×1800, 360×800 and 320×800, en/hi/te, all periods/amounts, zero medal, Top Workers, offline/retry recovery passed. No page errors.
- No physical Android device attached; real-session query/cards/privacy/nonworker checks remain blocked.

## Files changed in this installation request
- Generated migration and generated Supabase types (adds the no-argument JSON RPC signature).
- production/PREINSTALLATION.md and production/INSTALLATION.md (audit and execution evidence).
- VERIFICATION.md (historical staging-report pointer), roadmap.md (completed vs blocked tasks).

No application logic was edited in this request. The final commit ID is included in the delivered report and closing reply.
