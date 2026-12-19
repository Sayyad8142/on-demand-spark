# Recovery and installation status

STAGED REVIEW CANDIDATE ONLY. No production installation or activation was performed.

## Historical recovery result

The actual December and November official score-transition ledger is absent. There is no reliable exact-delta historical backfill source in the inspected data. Supporting completion/fault/reach rows identify events, not the worker's complete score immediately before and after the recalculation. They cannot recover intervening ratings, overwritten activity/online/ACK inputs, clamp/cap behavior or rounded components. The V2 snapshots are periodic shadow data covering 25 November–2 December, not the official event ledger. They must not be relabelled as genuine official history.

No historical change backfill is provided or executed. The migration captures current real stored scores as opening balances in the same lock-protected installation transaction; these are NOT point changes. Unknown scores remain unknown. Missing November and pre-installation December score changes remain explicitly unavailable. Even in January, Last Month may be partial because tracking would have begun mid-December. A failure gap makes coverage incomplete; recorded nonzero amounts are subtotals, not the complete monthly result.

## Installation/re-execution safety

`001_history.sql` is a fresh-install transaction. It checks the existing scorer fingerprint and exactly one current/equal state before changing anything. It sets 5s lock acquisition / 2min statement deadlines, then locks workers while opening balances and the trigger are installed. Existing tables/functions cause an atomic refusal rather than resetting records. Re-running it is not an upgrade or evidence rewrite. Do not install against a partial or different Admin history package. Re-audit compatibility and create an explicit incremental migration in that case.

Every new public table has explicit SELECT-only grants. Authenticated own-worker history reads use RLS and the verified-session reader; snapshots/contract/gaps have no client policies. The reader refuses soft-deleted, missing, anonymous and ambiguous worker links. App roles cannot invoke trigger internals. The ledger has no worker/booking FK that blocks deletions or destroys evidence.

The candidate isolates history-trigger work in a PostgreSQL exception subtransaction. Ordinary history/context/gap failures do not undo the original worker score write or the booking completion that triggered it. Subsequent readers report incomplete coverage if a gap is recorded, snapshots disagree or the chain breaks. Failure markers are best effort: if recording AND its marker fail, an intervening down/up returning to the same score could be undetectable. This is a remaining lossless-recording blocker, NOT a guarantee of every event under outage. Global transaction/process/database failures remain outside this guarantee. Synchronous recording can also add lock/query latency even though ordinary errors are isolated. Real restored-environment fault/latency testing is mandatory before any approval.

## Backup and rollback procedure

Before installation, the owner must create a private managed database backup/snapshot and verify restoration into an isolated environment. Capture fresh scorer/trigger/role/policy/cron definitions and approved hashes. The saved `BASELINE.sql` is a source reference, not a production backup. No backup or restored complete production trigger chain was available or certified here.

Rehearse installation and `ROLLBACK.sql` on that restored environment first. Rollback checks that the current calculator still matches the installed candidate registry, locks workers, removes the recorder, restores the saved scorer and revokes authenticated history RPC execution. It preserves history/snapshot/contract/gap evidence and does not change worker scores, bookings or payout rows. It refuses to overwrite a subsequently changed scorer. Existing installed worker APIs are not dropped. After rollback, show unavailable/error rather than reuse stale history. Do not re-enable the same ledger over an untracked gap; an approved tracking segment migration is required.

## Admin alternative

Admin snapshot `9cce7588` contains an asynchronous score-history proposal. Its queue gateway changes when source-triggered scores are updated (independent processing on the existing 15-minute scheduler). Its older test report is not live installation evidence. The present request prohibits unapproved cadence changes. This candidate keeps cadence but may lose events under recorder outage. Neither package may be installed until the owner/Admin resolves that trade-off and the full restored-chain gates in `ADMIN-PROMPT.md` pass. Do not stack both packages.
