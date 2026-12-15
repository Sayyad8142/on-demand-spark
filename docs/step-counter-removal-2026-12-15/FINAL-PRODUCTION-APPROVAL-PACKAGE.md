# Step-counter retirement — final production approval package

Date: 15 December 2026. Continues from `de2ec6d3`; completed Worker tracking removal and earlier Admin patch work were not repeated.

**Release status: NO-GO until the approved production changes are executed with explicit confirmation, Admin is integrated in its own project, and signed Android/device checks pass.**

No production migration, live score/availability change, Edge deployment, payment/provider change, app publication or Play upload occurred. Production evidence came from SELECT-only queries, logs and one schema-invalid heartbeat request that cannot write a heartbeat.

## 0. Update — final implementation approval (15 Dec 2026, later the same day)

The owner approved the Admin OTP policy, the final scoring policy, the 45-minute/6-hour diagnostic thresholds,
the migration sequence and the Cashfree test-only correction. Since then:

- **Admin completion policy prepared and tested** — `admin-otp-policy/` (migration, rollback, verification, Admin
  panel patch, 16 isolated database tests). This supersedes the "Universal Start-before-End policy: FAIL — owner
  must select a policy" row below: the policy is chosen and staged; it is not yet applied.
- **Cashfree test corrected (test file only)** — `admin/cashfree-test/`. Full Admin Edge suite on a private copy:
  192 passed, 0 failed, 12 ignored.
- **Fresh pre-execution verification** — `PRE-EXECUTION-VERIFICATION.md`. All fingerprints match; six workers now
  show a projected change (the table in section 2 below is the earlier reading).
- **Final Admin prompt** — `admin/ADMIN-INTEGRATION-PROMPT.md` covers all three Admin changes.

Still nothing executed in production: no migration, score, availability, function deployment, payment change,
publication or Play upload.

## 1. New blocker decisions and evidence

| Area | Status | New evidence / remaining action |
|---|---|---|
| Combined score-policy preparation | PASS | One final migration retires step penalties, excludes exact historical step events and removes only +8/+3 heartbeat-age bonuses. Other score terms remain. |
| Private all-worker preview | PASS | Read-only projection completed for all 51 workers; five directly policy-affected. Per-worker UUID output remains private; aggregates are below. |
| Single score correction | PASS (preparation) | Final 002 recalculates every worker once and includes the step-history cohort. Legacy 002/005 and optional 004 are marked superseded. |
| Production scores/penalty shield | PENDING | Live fingerprints still match the pre-policy baseline. Final 001/002 have not been executed. |
| 45-minute/6-hour diagnostic reachability | PASS (preparation) | Final 003 changes only reachability status/score. It does not write availability, eligibility or priority. Isolated age/token/permission/ACK tests pass. |
| Current heartbeat-based auto-OFF | PASS for inspected live controls | Auto-offline setting OFF, SQL auto-offliner no-op, health-watchdog cron inactive, Admin watchdog observe-only, emergency pauser selects no targets. No live availability was changed. |
| Watchdog deployment parity | PENDING | Obsolete Worker watchdog can pause after five minutes, so its Worker deploy folder/config path is removed. Actual deployed watchdog source is unavailable; no recent logs and scheduler is inactive. Admin observe-only replacement is staged, not deployed. |
| Current dispatch eligibility | PASS for inspected live rules | `connection_freshness_hours=0`, strict reachability OFF, uniform ranking ON. Manual availability and other qualification rules are unchanged by the package. |
| Non-uniform dispatch fallback | PENDING policy awareness | If uniform ranking is later disabled, existing 10/30-minute/2/24-hour freshness ordering returns. This package deliberately does not change dispatch ordering. |
| Scheduled Maid OTP root cause | PASS (investigation) | Confirmed Admin OTP override completed from `assigned` without Start verification. Not a Worker completion race. |
| Universal Start-before-End policy | FAIL | Live Admin RPC still permits this bypass. Owner must select/approve the override policy; no OTP record or policy was changed. |
| Worker closing concurrency/current serving behavior | PASS | Deployed DB verifier locks the rows and requires Start; current completion logs show the reviewed transactional Edge markers. Admin override is separate. |
| Exact deployed Edge versions/hashes | PENDING | Behavior matches reviewed completion/heartbeat implementations, but available tools do not expose numeric deployed versions or source hashes. Fresh exports are required for provenance. |
| Obsolete Worker Edge deployment guard | PASS | Completion, heartbeat and health-watchdog folders/config entries are removed from Worker deploy paths and explicitly denied by tests. Live functions were not deleted. |
| Cashfree test root cause | PASS (investigation) | Extra GET is the intentional account+IFSC pre-creation lookup; test expectation is outdated. Proposed strengthened test is documented separately; no payment file changed. |
| Latest Admin patch preparation | PASS | Latest accessible actual source snapshot remains `7fd5e01f`; the patch dry-run passes again. Standalone integration prompt supplied. |
| Actual Admin merge/authenticated screens | PENDING | This chat cannot modify the Admin project. Disposable-copy results are not production integration. |
| Signed AAB/physical devices | PENDING | Requires owner Mac signing setup, Play upload-history check and physical phones. |

## 2. Final score policy and updated private-preview totals

Historical signature remains exactly `source='auto' AND note LIKE 'auto-detected: %' AND reach_outcome='not_reached'`.

- Historical movement-origin incidents: **321 across 25 workers**.
- Recent seven-day incidents: **5 across 3 workers**.
- Current preview: **51 workers**, all included in the single proposed recalculation.
- Directly affected by step exclusion or heartbeat-bonus removal: **5 workers**.
- Heartbeat bonus currently present: one worker at +8 and four at +3.
- Other workers have zero projected policy delta; routine recalculation can still align stored values with current time-based inputs.

Anonymous combined projection (not live score changes):

| Worker | Recent step events | Heartbeat bonus removed | Stored before | Recomputed before | Projected after | Combined delta |
|---|---:|---:|---:|---:|---:|---:|
| A | 3 | 8 | 36.45 | 44.45 | 51.45 | +7.00 |
| B | 1 | 3 | 67.20 | 62.20 | 64.20 | +2.00 |
| C | 1 | 3 | 21.65 | 24.65 | 26.65 | +2.00 |
| D | 0 | 3 | 47.00 | 42.00 | 39.00 | −3.00 |
| E | 0 | 3 | 22.50 | 25.50 | 22.50 | −3.00 |

For the three step-affected workers, step-only corrections remain +15/+5/+5; removing their current heartbeat bonuses produces the combined +7/+2/+2 result. Do not add deltas to stored scores. Clamps, late-Start terms, ACK/acceptance bonuses and the 15-minute scheduled recalculation make the actual final 002 before/after output authoritative.

The 51-row per-worker preview is delivered separately as `DIDI-NOW-PRIVATE-SCORE-IMPACT-2026-12-15.csv`. It contains worker UUIDs and must remain private; it is deliberately excluded from the integration ZIP and repository.

Preserved intentionally: completion, online hours, rating, rating bucket, 24-hour last-seen recency (+5), ACK bonuses, acceptance bonus, genuine not-reached incidents, Admin faults, no-ACK and push-suppression penalties, late-Start penalties, caps and buckets. The retained +5 recency term can indirectly reflect heartbeat updates; it remains because the owner explicitly preserved every other scoring rule. Its 24-hour window tolerates ordinary Android scheduling delays.

## 3. Heartbeat compatibility conclusion

The 45-minute/6-hour proposal is approved as a **diagnostic reachability** contract, not proof that a phone is available or can receive a push:

- Up to 45 minutes with valid token/permission and no misses: healthy, no age deduction.
- Beyond 45 minutes: 25-point diagnostic deduction; beyond six hours: 50-point deduction.
- Missing token, denied notification permission and repeated no-ACK evidence retain their independent deductions.
- It never switches manual availability OFF and does not change dispatch eligibility or stored priority.

Retained connectivity remains event-driven/best-effort: network-constrained WorkManager at Android's minimum 15-minute periodic cadence, launch/resume, push receipt, token refresh, reboot recovery and the 30-minute JS interval while running. Android may defer these mechanisms; no new foreground service, sensor tracking or aggressive polling is introduced.

Current live dispatch does not exclude workers solely for heartbeat age: freshness limit is 0 and strict reachability is OFF. Uniform ranking is ON, so current ordering uses longest time since last offer rather than connection recency. If Admin disables uniform ranking later, the existing non-uniform freshness groups/order will again disadvantage delayed devices; that is a separate dispatch-policy decision and must not be silently changed in this retirement.

Genuine delivery problems remain visible through token state, notification permission, missed ACK/no-ACK counters, notification-health recomputation, missed-offer diagnostics and delivery receipts. OTP alarms and payout notification display/event logic have no heartbeat-age gate in the inspected source. Actual locked-screen, killed, reboot and payout-push delivery still requires physical-device verification.

## 4. OTP discrepancy root cause and remaining discrepancy scope

For the 9 December scheduled Maid booking:

- Start OTP was required and issued to the current worker.
- Five Start attempts ended in lock; there is no verified Start row, Start release, `started` transition or `started_at`.
- Completion moved directly from `assigned` to `completed` and recorded an `admin_completion` event with an Admin UUID.
- There is no transactional closing-verifier audit row or closing-attempt record.
- Worker app 10.0.07 appears in device telemetry, but the Admin audit identifies the actual caller class; Worker version is not the cause.

Live `admin_complete_booking_with_otp` checks Admin and closing OTP but does not require Start verification. The current Admin screen calls it directly. This exactly explains the evidence. The Worker transactional verifier would have returned `START_NOT_VERIFIED` and written a refusal audit row.

An expanded 14-day check found eight flagged OTP completions without `started_at`. Seven occurred on 2–5 December, before the 7 December transactional closing-verifier migration; this investigation does not attribute their individual causes. The 9 December Admin-override case is the one in the current seven-day release sample. Current seven-day totals remain 35 bookings, all Start-flagged; 20 Worker-labelled OTP completions consist of 19 with transactional verification evidence and this one Admin override.

**Required owner choice before release:** either require the same Start rule for Admin OTP completion (recommended), or retain an explicit audited Admin exception with truthful `admin` source/caller labelling. Do not backfill Start evidence, reset OTPs or rewrite the affected booking. See `otp-investigation/ROOT-CAUSE.md`.

## 5. Deployed Edge verification and safe packages

- `complete-booking-with-otp`: recent production logs show `[CLOSING_OTP] verdict` followed by `[BOOKING_STATUS_AFTER]`, matching the reviewed Admin source. The staged source calls only the locked DB verifier and reads existing payouts; it never creates/restores them.
- `worker-heartbeat`: schema-invalid `{}` returns 400 `invalid_request`, matching the reviewed Admin Zod implementation and distinguishing it from the obsolete Worker copy's `worker_id required` response. Live token-repair logs show authorized heartbeat activity. No valid heartbeat mutation was sent by this audit.
- `worker-health-watchdog`: live cron is inactive and no recent logs were returned. Source parity is unknown. Do not invoke an unknown deployed watchdog because the obsolete Worker implementation can write availability.
- Numeric deployed versions/source hashes are not exposed by the available tools. A read-only CLI export attempt also lacked management access-token authorization, so no deployed source was retrieved. Before deployment approval, export the actual deployed sources with dashboard version identifiers and compare SHA-256 to `edge-deploy/MANIFEST.md`; behavioral evidence is not a source hash.
- Reviewed Admin replacements and all shared auth dependencies are staged under `edge-deploy/`, outside auto-deploy folders. All entry points pass Deno type validation.
- Worker `supabase/functions` and `config.toml` no longer contain deployable completion/heartbeat/watchdog copies. The allowlist explicitly marks them Admin-owned. This does not remove live functions.

## 6. Cashfree failure — separate outcome

The actual sequence is `GET deterministic-ID → GET account+IFSC → POST create → GET deterministic-ID after 409`. The second GET is intentional duplicate prevention introduced by the current beneficiary-lookup implementation. The result remains `reused`, with no review-required flag, bank-verification write or payout write.

Verdict: **expected lookup behavior; outdated test expectation**, not evidence of unnecessary registration or a payout defect. A proposed strengthened test checks URLs and adds a matching-existing-beneficiary case. It remains excluded from this patch pending separate payment-test approval. See `CASHFREE-TEST-ROOT-CAUSE.md`.

## 7. Exact consolidated execution checklist

### A. Required before any production rollout

- [ ] Owner resolves the Admin OTP-override policy; Admin implements/tests that separately approved policy. Do not hide the historical exception by editing its records.
- [ ] Open the Admin project and apply/rebase `admin/retire-movement-ui.patch` using `admin/ADMIN-INTEGRATION-PROMPT.md`. Run complete Admin tests/build/typecheck and authenticated screen checks there.
- [ ] Export actual deployed completion, heartbeat and watchdog source/version evidence; compare with `edge-deploy/MANIFEST.md`. Stop on unexplained drift.
- [ ] Confirm current live settings remain: heartbeat auto-OFF `off`, freshness hours `0`, strict reachability `off`, uniform ranking `true`, watchdog cron inactive.
- [ ] Save fresh private backups and current function definitions. No payment configuration or payout migration belongs to this rollout.

### B. Fresh read-only preview and fingerprints

Run `database/final/000_final_read_only_preview.sql`; save its per-worker output privately. Recompute aggregates and stop if the affected cohort changes unexpectedly. Immediately before migration, verify:

```sql
SELECT
  md5(regexp_replace(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure),'\s+$','')) AS priority,
  md5(regexp_replace(pg_get_functiondef('public.trg_auto_reach_event_from_movement()'::regprocedure),'\s+$','')) AS movement,
  md5(regexp_replace(pg_get_functiondef('public.compute_worker_reachability(uuid)'::regprocedure),'\s+$','')) AS reachability;
```

Expected pre-policy fingerprints: priority `4597a6b4ddce3e0ab8ac3baa745153d3`, movement `b7db28f21d2d682535b60b04a3a5c87a`, reachability `ebe60f2793da36d3f87ee7f50b3d60e9`. The migrations also fail closed on drift.

### C. Production migration order — separate execution approval required

1. `database/final/001_final_score_policy.sql` — combined penalty shield, exact historical exclusion and equal heartbeat-bonus removal.
2. `database/final/003_final_connectivity_thresholds.sql` — diagnostic-only 45-minute/6-hour reachability.
3. `database/final/002_final_recalculate_all_workers.sql` — **once**, after separate score-correction approval; save private before/after rows.
4. `database/final/004_final_verification.sql` — read-only verification and retained-history inventory.

Expected post-policy fingerprints: priority `f3fcdfaf14d2b4a2e215764d1838ed8f`, no-op movement function `21d24f7ff617b572000635f3737e46f9`, reachability `0d832b19c0a33f33a84afd351cfb03e8`.

**Do not execute legacy 001/002/003/004/005. They are superseded. Final 002 already includes movement-affected workers, so no second correction is needed.**

### D. Compatibility and Edge requirements

- Keep movement tables/columns/history and compatible endpoints. After final 001, legacy movement inserts/updates hit a no-op trigger and exact late-arriving step events are excluded from scoring.
- Optionally deploy the prepared authenticated no-write legacy movement endpoints only with separate function approval; they are not required for the database penalty shield.
- Deploy staged completion/heartbeat replacements only if fresh source comparison shows drift and backups/approval exist.
- Keep the watchdog observe-only and scheduler disabled. Do not deploy/invoke the legacy five-minute Worker watchdog.
- Verify old and new Worker versions can accept/reject and complete permitted bookings without movement penalties; do not force updates during active work.

### E. Post-execution verification

- Run final 004 and compare private correction output with the preview; investigate differences caused by time-based terms rather than adding offsets manually.
- Confirm genuine recent customer/Admin incident count is unchanged and movement history tables/rows remain present.
- Confirm no new `admin_completion` rows bypass the owner-approved Start policy. Never query or print OTP codes.
- Observe heartbeat writes and reachability diagnostics without expecting availability changes. Test token loss, permission denial and missed ACK separately from heartbeat age.
- Exercise instant/scheduled Maid/Bathroom, reassignment, cancellation, duplicate completion and offline/reconnect using approved test bookings only.
- Verify current Worker completion uses the transactional verifier and Admin override behavior matches the explicitly chosen policy.

## 8. Signed Android and physical-device release gate

Current source remains 10.0.09 / 109. Confirm 109 exceeds every uploaded Play versionCode across tracks and drafts. Follow `docs/android-release-10.0.09-109.md`; no AAB was generated here.

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
bun install --frozen-lockfile
read -r HIGHEST_PLAY_CODE
bun run release:plan -- --highest "$HIGHEST_PLAY_CODE"
bun run android:release-check "$HIGHEST_PLAY_CODE"
bun run test --maxWorkers=2
oj typecheck -b --noEmit
bun run build
bunx cap sync android
bun run android:verify-permissions
(cd android && ./gradlew testDebugUnitTest :app:processReleaseMainManifest bundleRelease)
AAB=android/app/build/outputs/bundle/release/app-release.aab
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
shasum -a 256 "$AAB"
```

Use `tsgo -b --noEmit` if `oj` is unavailable. Compare the signing certificate with Play's upload certificate and run bundletool validation/manifest dump as in the release guide. Removed: ACTIVITY_RECOGNITION, FOREGROUND_SERVICE_HEALTH and MovementTrackingService. Retain FCM, overlays, OTP media/alarm, network, wake-lock and reboot components.

Physical devices: upgrade over an old tracking release; registration/onboarding and Skip bank; saved slots/manual ON; foreground/background/locked/swiped/reboot/force-stop separately; offline/reconnect and expired-login refresh; notifications/accept/reject; Start/End OTP for all four booking combinations; reassignment/cancellation/duplicate races; Admin lifecycle screens; old-client no-penalty proof; booking and payout notification taps. Use simulated payouts only—no real transfers. Record OEM/Android version and battery restrictions.

## 9. Rollback

Use `database/final/ROLLBACK.md`. Never restore movement penalties or the old five-minute watchdog during application rollback. Keep final 001 installed, preserve history and private correction evidence, and do not blindly restore stale scores or 2/5-minute reachability. Edge rollback requires actual deployed backups, never deleted Worker copies. Any Worker rollback is a new higher-version signed release with full checks; owner controls Play upload.

## 10. Preparation validation

- New isolated final-policy suite: **6 tests passed**; combined focused run with connectivity, Edge-package and deployment guards: **20 tests passed**.
- Edge package: all three entry points pass `deno check`; static hash/safety regression tests added.
- Latest Admin patch dry-run: passes on `7fd5e01f`. No new Admin production test claim is made.
- Full Worker regression suite: **159 files / 1,566 tests passed**. Latest automatic build entries are build OK; changed-test scoped lint and `git diff --check` pass. Native compilation, signing and real-device behavior remain unverified here.
