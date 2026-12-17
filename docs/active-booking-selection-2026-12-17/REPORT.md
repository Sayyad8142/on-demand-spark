# Final booking-selection correction — 17 December 2026

## Result and scope
Approved display correction implemented; production remains unchanged. Preserves reliability commit `4d878aff`, accepted performance phases and subsequent OTP recovery work. No further optimization, no publication, no Mandatory Update, no real customer bookings or financial transactions.

### Before → after
| Path | Previous | Corrected candidate |
|---|---|---|
| Server snapshot | Newest created active row, LIMIT 1 could choose tomorrow's assignment | Staged invoker-rights reader returns priority selected legacy booking + complete safe own active candidates |
| Installed old server + new app | Trusts one row then hides future assignment, never considers ongoing work | Explicit-column own-worker fallback reads active candidates and selects ongoing work first |
| Home/realtime | A different newly assigned row could replace ongoing work; end could leave no next candidate | Shared selector preserves ongoing priority, followed by authoritative refetch for next work and anomaly count |
| Future schedules | Upcoming section hidden while any active job exists | Upcoming section remains visible beside current work, excludes the displayed booking |
| Multiple ongoing | No warning, one newest row | Same deterministic choice, all ongoing booking IDs in worker warning and existing support entry for Admin investigation |
| Scheduling parity | Home uses device-local rounded minutes; server no visibility filtering | Selection-only business IST with same rounded ten-minute boundary; dispatch/offer/OTP timing unchanged |
| Account isolation | Upcoming read could complete after its account disappeared | Bounded read + account/lifetime guard, old responses cannot populate B; uses shared existing booking listener |
| Alarm-lock safety | Empty selected display could be mistaken for no active server work | Lock-release check uses raw active candidates; hidden future work is not proof of booking end |

Exact priority: started/in_progress; then accepted/on_the_way; then eligible assigned. Within priority, newest creation, UUID ascending tie-break. Future assigned excluded before selection. Completed/cancelled/pending excluded. No status or eligibility rule introduced. See COMPATIBILITY.md for rationale, no customer Completion OTP and hosted grants/RLS evidence.

## Verification
- Automated selector: ongoing/new/future cases, multiple unexpected ongoing, same times/statuses, completion/cancellation, existing rounded boundary, malformed schedules, realtime priority and stale event protection.
- Isolated PostgreSQL: real staged migration executed ONLY offline, own/deleted/anonymous access, extra-field backward compatibility, safe columns, deterministic ties, status handoff, IST boundary parity and rollback. No production database writes.
- Hook/component: old single-row response falls back correctly; structured missing/refused server replies, errors, one shared channel, reopening, account keys, delayed A→B upcoming response, ongoing anomaly updates and completion next-job behavior.
- Existing regressions include slow/stalled/interrupted-network recovery, account-generation isolation, training, community-list refresh, OTP, update, payment/payout, notification and native-source safety rules.
- Real running browser with isolated mocked backend: ongoing plus upcoming, old-server fallback after reopening, multiple ongoing warning, foreground recovery, en/hi/te warning, zero page errors. Screenshots saved here. No authenticated hosted worker or physical FCM verification is claimed.
- Independent read-only review: zero behavioral findings. New-code lint warnings were corrected; inherited Home lint issues remain out of scope, repository-wide lint is not claimed clean.
- Complete final sequential regression: **195 files / 1,854 tests passed**, 299.86 seconds. Earlier parallel run had two unrelated PGlite setup timeouts; sequential rerun passed unchanged test limits and assertions.
- Final `oj typecheck -b --noEmit`: **passed**. Production build: **passed**, 5.03 seconds; existing >500 kB chunk warning retained, no additional optimization.
- Capacitor Android synchronization and permission/bundle guard: **passed**. **106 production files** byte-identical to Android copies; SHA-256 manifest in ASSET-CHECKSUMS.json. Environment-specific generated Gradle dependency paths were restored; the signing Mac regenerates them during its own sync.
- Java/Kotlin native checks and full Gradle/signing: **not run this turn**, tools unavailable here; physical-device results remain pending, not passed.
- Source correction commit: **9a849673**. Final asset/report commit follows this source without changing application logic.

## Required production migration
`001_selection.sql` replaces only `get_my_active_booking()`. Transaction guard checks hosted baseline MD5 `5572a311264d801fdb9bc8f6fe559c6c`. Signature/legacy fields, safe columns, own-worker resolution, RLS/invoker, STABLE, search path and restricted grants retained. BASELINE.sql + ROLLBACK.sql restore the prior reader without modifying booking records. Separate execution approval required. No Edge deployment or Admin Panel code changes required for this selection correction; unexpected jobs require manual Admin investigation, not automatic repair. The earlier OTP Admin handoff remains separate and pending.

## Release decision
Client candidate is prepared for isolated physical Android testing after final automation. NOT READY for Play publication: physical-device/real FCM/installed-client checks, full Gradle/signing and highest uploaded Play code remain pending. 10.0.10 (110) provisional; no signed APK/AAB produced. Fresh web-asset checksums accompany this candidate. Follow MAC-RELEASE.md and DEVICE-CHECKLIST.md. Stop further development/optimization; production execution and publication need separate approvals.

Git workflow limitation: platform rules prohibit branch switching/fetch/merge from this session. Changes are committed locally for platform saving, not a claimed GitHub PR, merge or publication.
