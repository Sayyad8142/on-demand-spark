# Safe rollback boundaries

**Superseded by `final/ROLLBACK.md` for the approved combined package.**

The baseline files are evidence and recovery inputs, not automatic rollback scripts. Never restore the original movement-to-not-reached trigger or unfiltered scoring function during an app/endpoint rollback: doing so reintroduces worker penalties.

Keep the retirement classifier, no-op trigger, score filter, tables and history. Revert only the Worker source/approved Admin UI/endpoint binary as needed, rebuild with a fresh higher Android code and keep the penalty shield. Capture actual corrected score evidence privately; do not reinstate stale scores or delete reach events. Admin must reconcile/rebase any subsequent score-policy changes onto the single exclusion predicate rather than replace the whole function blindly.

For connectivity rollback use the reviewed baseline compute_worker_reachability definition only with separate approval and device evidence, since its old 2/5-minute thresholds are incompatible with deferred 15-minute WorkManager scheduling. No production rollback or change was executed in preparation.
