# Didi Now Partner — Worker App request-load audit

Date: 29 December 2026. Base: `34e8f68d`; client candidate only. No deployment, backend edits, account reset, booking, OTP message or financial transaction was performed.

## Executive conclusion

Safe client reductions are prepared. The largest healthy foreground expense is still the booking recovery check: **360 calls/hour/online worker**. It is intentionally retained. Reducing it without measured push/Realtime reliability would risk missed offers. Native background recovery remains 30 seconds; hidden browser tabs and phones reporting network-offline do not poll.

The database is shared with Admin and the User App. A statement timeout appeared at **20:15:11 UTC**; administrator-command connection terminations appeared at **20:12 UTC**. These logs confirm recent failures, not their root cause. Cumulative database statistics show substantial Admin/reporting and presence-snapshot work, so attributing the incident only to Worker traffic would be unsupported.

## Evidence and inspection scope

Inspected Worker source, mounting/callers, timers, subscriptions, local Android services, query keys, pagination and existing tests; obtained read-only hosted slow-query statistics, selected PostgreSQL logs, aggregate Edge request logs and cron metadata. No load test against production.

Top cumulative shared statements returned by `pg_stat_statements`:

| Statement pattern | Calls | Mean ms | Total ms |
|---|---:|---:|---:|
| `admin_pending_cash_settlements()` | 4,294 | 607.49 | 2,608,562 |
| Ordered `worker_ratings` list | 26,192 | 32.66 | 855,486 |
| `wallet_transactions` / `profiles` reporting join | 1,155 | 497.43 | 574,536 |
| Full workers-row reads, first normalized variant | 68,537 | 7.44 | 510,048 |
| `worker_presence_snapshots` inserts | 23,416 | 18.03 | 422,082 |
| Worker heartbeat-shaped updates | 82,439 | 4.13 | 340,648 |

Statistics cover an **unknown cumulative window**, not one hour. The unqualified `pg_stat_statements_info` reset-time lookup was unavailable. These counts are not attributable to individual Worker app versions. No write statement was executed for analysis.

The selected last-hour Edge log result contained wallet-read (8), cashfree-imps-payout (3), and four maintenance endpoints (2 each), with no reported 5xx in that result. It contained no Worker heartbeat/poll sample: this does **not** establish zero actual Worker traffic, full telemetry coverage or a healthy database.

## Feature-wise inventory and prepared changes

Rates below are client HTTP endpoint calls, **not** SQL statements, rows written, WebSocket frames or billing estimates. One endpoint may perform several database reads/writes. Foreground rates assume mounted screens, healthy responses and no lifecycle events.

| Feature | Before: API frequency | Current writes | Duplicate/unnecessary work | Prepared optimization | Expected reduction | Files / evidence | Risk / remaining work |
|---|---|---|---|---|---|---|---|
| OTP/authentication | Explicit send/verify; SDK refresh; Auth provider checks session every 10 min and may refresh within 15 min of expiry; native resume may refresh within 10 min | Auth-service session operations, not ordinary worker-profile writes | SDK auto-refresh + explicit refresh checks overlap in responsibilities; local `getSession` is not inherently an HTTP call | Audited; preserve OTP/session behavior | No fixed saving claimed | `src/contexts/AuthContext.tsx:250–307`, `src/hooks/useAppState.ts:26–54` | Consolidating refresh owners needs a dedicated authenticated native-resume test; not changed |
| Worker profile | One own-row read, legacy fallback only if missing; shared query fresh 2 min, retained 10 min | None on read; deliberate edits only | Shared key already prevents concurrent repeated consumers; cached display never authorizes work | Preserve cache and identity controls | Already optimized | `src/hooks/useWorkerProfile.ts:31–64,83–100` | Eligibility must remain server-owned |
| ON/OFF and saved availability | Explicit tap/save; setup reads shared while in flight; health reads saved slots every min | Explicit availability action; seven-day save batch | Health's display reads continued in background | Pause background/network-offline health reads; bounded failure burst | 60 slot reads/hour removed while hidden | `src/hooks/useWorkerHealth.ts:133–165`; `src/pages/Availability.tsx:281–319`; `src/lib/ownWorker.ts` | Do not cache ON tap validation or change slot matching |
| JS heartbeat | Open/login/resume + 30 min; at most 3 attempts per trigger | Receiver activity/health writes; exact total hosted statements per call not established | Analytics interval/retries ran while hidden; web/native resume overlap | Skip hidden/offline JS beats; keep 30 min and account pinning | 2 endpoint calls/hour while hidden, plus avoid hidden retry writes | `src/hooks/useWorkerHeartbeat.ts:8,29–59,61–91` | Native 15-min heartbeat remains; do not infer OFF from no heartbeat |
| Native heartbeat / boot | 15-min WorkManager minimum (~4/hour), open/resume/boot/FCM/token events | Server heartbeat/boot registration, possible ACK flush | Native open + resume + JS are separate owners; FCM receipt calls boot-ping + heartbeat | Audited, retained; handoff for Admin-backed deduplication | No native saving claimed | `android/.../HeartbeatWorker.kt:32,44–57`, `MainActivity.kt:129–130,160`, `MyFirebaseService.java:77,605`, `FcmBootSyncWorker.kt:60` | OEM scheduling/device proof required; native diagnostics and delivery must not be weakened |
| Booking offer backup | Online: 10 sec foreground (360/hour), 30 sec background (120/hour), open/resume/reconnect; already zero when availability OFF | Endpoint may recover expired offers; exact hosted write count not inspected | Hidden browser polling; requests lacked a bounded lifetime; outages repeated at normal cadence | Single bounded request, cleanup/late-response rejection; browser-hidden/network-offline pause; outage delay 20/40/60 sec with jitter, normal 10 sec on recovery | Foreground healthy cadence unchanged; hidden browser removes 120/hour; persistent failure approaches ~60/hour rather than 360 | `src/hooks/useBookingPollingFallback.ts:57–141`, `src/lib/readLoop.ts:19–59` | Native background 30-sec recovery retained; outage recovery can be delayed up to 60 sec, live push/Realtime remain intact |
| Scheduled bookings | Same offer paths; display uses existing server/prealert/10-min guard; own assigned work remains active independently | No new scheduling writes | No independent phone dispatch scheduler added | Preserve guard and dispatch ownership | No dispatch saving claimed | `src/lib/scheduledBookingGuards.ts:1,52–61`; unchanged native/scheduled paths | Hosted dispatch jobs 16/17 are currently paused; cannot certify live delivery from synthetic tests; never resumed them |
| Active booking | Shared account-keyed first snapshot; event/focus refresh; accepted-event recovery burst | Reads only, action RPCs unchanged | Home + shell already share one active-job channel/listener set | Retained; no change to acceptance/OTP/cancellation readback | Already optimized | `src/hooks/useActiveJob.ts:31–89,95–167,184–195` | Recovery burst deliberately not removed |
| Home “today” summary | If mounted: every min, 2–3 calls (completed rows + scheduled RPC + own-assignment proof) | None | No in-flight bound; overlapping lifecycle checks | Shared scheduling primitive, visible only, bounded failure burst | Zero while hidden; no concurrent duplicate reads from loop | `src/hooks/useHomeToday.ts:24–59` | `HomeTodayCard` is not mounted by current Home; **excluded from default hour estimates** |
| Home training config | One config read per 5 min (12/hour) while eligible | None | Timer continued in background; late native listener could leak | Visible-only loop, finite outage burst, disposed listener cleanup; video still tap-to-play | 12/hour removed while hidden | `src/hooks/useHomeTrainingVideo.ts:22–51`; `src/components/HomeTrainingVideoSlot.tsx:12–16` | No changes to training playback/visibility policies |
| Earnings/history | On screen open, explicit refresh, financial events/focus, more-page request; no interval | Zero financial writes | Unused complete legacy payout ledger loaded just to delay scroll; zero-cache V2 reads; focus + visibility repeated full refresh | Remove unused ledger reader/subscription, 30-sec display cache/5-min memory retention, coalesce resume signals | At least one full legacy ledger read/page chain per Earnings visit removed; repeated same-window reads avoided | `src/pages/Earnings.tsx:12–36`, `PayoutProgrammeSummary.tsx:16–17`, `PayoutHistorySection.tsx:19–46` | No balance calculation or Paid confirmation changed; financial events still invalidate authoritative reads |
| Historical pagination | Bookings 15/page; payouts 50/page; score screen 20/page; older ledger uses 1,000-row pages with fail-closed completeness | None | Old full-ledger reader still required in Bookings mapping/totals; score month view drains pages for exact totals | Retain real pagination/cursor guards; remove only unused Earnings reader | Payload/read savings on Earnings; no invented fixed percentage | `src/pages/Bookings.tsx:36,103–135`; `src/lib/hybridPayoutApi.ts:226–230`; `src/lib/workerPayoutsApi.ts:8–33`; `src/hooks/useScoreHistoryScreen.ts:7–13` | Never truncate a ledger to reduce requests or present partial totals as complete |
| Bank status | Bank + V2 read on mount/focus/reconnect; pending setup every min (2 calls/min) | Only explicit secure submission; no verification/payout initiated here | Pending bank status polled on Home/Profile; save did explicit refetch **and** shared invalidation; BulkPe confirmation callback repeated internal invalidation | Poll pending bank only on AccountDetails; preserve mount/resume/manual/financial refresh; remove duplicated save/confirmed callback refresh | Up to 120/hour removed on Home/Profile when pending; one duplicate refresh per save/confirmation avoided | `src/hooks/useBankDetails.ts:10–38`, `src/pages/AccountDetails.tsx:20–30,40`; `BulkpeWorkerVerification.tsx:24` | AccountDetails still has two separate V2 readers (bank enrichment + programme); consolidation needs precedence/isolation work and remains explicitly deferred |
| Worker priority and rating summary | Each every 5 min (24/hour combined) plus **every worker UPDATE**, mount/resume/completion | None | Separate identical worker channels; unrelated heartbeat updates triggered both reads | One reference-counted worker display channel/loop; compare only display fields; conservative first/partial event refresh; no display HTTP refetch in background | Two channels → one; subsequent unchanged display events → zero HTTP reads; steady summary rate remains 24/hour | `src/lib/workerDisplayRefresh.ts:5–55`; `src/hooks/useWorkerPriority.ts:19–25`; `src/hooks/useWorkerRatings.ts:12–25` | Missing event fields force a read; no client scoring/authorization added |
| Detailed customer reviews | Only detailed review screen: 30-sec refresh; one review RPC + own booking joins per 200 IDs | None | All reviews repeatedly reloaded; separate interval from shared summary | Event/resume refresh + shared 5-min safety refresh, screen-only | Safety reload cycles 120 → 12/hour (90%); join calls scale with IDs | `src/hooks/useWorkerRatings.ts:16–25`; `src/lib/workerRatings.ts:83–105` | Event loss may delay passive display up to 5 min; manual refresh remains available through query refetch |
| Score history | Only Profile’s small recent preview / ScoreHistory; no interval, 30-sec cache; dedicated screen drains own pages | None | No startup history poll; exact monthly totals require all pages | Retained; no unbounded background poll added | Already optimized | `src/hooks/usePerformanceScoreHistory.ts:10–28`, `src/components/profile/RecentScoreChanges.tsx:11`, `src/hooks/useScoreHistoryScreen.ts:7–13` | Fully lazy **dedicated** history; Profile intentionally still shows recent changes |
| Profile completed count | One full completed-bookings list on Profile open, only used for length | None | Unneeded row payload, potentially capped list | Count-only/head request with identical own-worker/completed filters | Same call count, near-zero row payload | `src/pages/Profile.tsx:186–195` | Exact count still costs database work; not a financial ledger |
| FCM registration | Event driven; token sync serialized/account-bound; unchanged active token has zero updates | On actual token change: workers update + legacy mapping upsert; extra checks | Registration/repair/resume can overlap; already prevents same-token concurrent writes | Preserve compare-and-swap/current-token validation; share concurrent push health reads; repair listener cleanup | N simultaneous health reads → one; unchanged-token writes were already zero | `src/lib/pushToken.ts:156–214,234–260`; `src/hooks/useAutoPushRepair.ts:40–62` | No token-readiness cache; account/device revalidation retained |
| Push health | Native: mount/resume/reconnect and every 3 min (20/hour); permission and Firebase calls are local/provider work | Read only; repair may record failure/provision token | Periodic health reads continued hidden; guard and coordinator queried concurrently | Skip hidden/network-offline interval; concurrent account-keyed health promise | 20/hour removed while hidden; concurrent reads coalesced | `src/hooks/usePushHealthGuard.ts:140–176`, `src/lib/pushToken.ts:234–260` | Settings/manual repair always re-read OS state; genuine rotation not suppressed |
| Realtime and navigation | Active-job, offer requests, assigned-elsewhere dismissal, score/rating, financial screen channels | Callbacks are reads/telemetry; business mutations unchanged | Duplicate score/rating channels; late listener resolution on automatic repair/training | Refcount display channel; late handle removal; stop loop on unmount; keep mandatory offer channels | One fewer default display channel; lifecycle duplicates reduced | `src/lib/workerDisplayRefresh.ts:5–55`, `src/hooks/useAutoPushRepair.ts:40–62`, `src/hooks/useBookingRequestsRealtime.ts:17–113` | No removal of assigned-elsewhere or own-offer channels |
| Retries/unavailable Supabase | Existing startup reads fail after 6s and finite recovery; push repair uses four finite attempts; finance display typically one retry | Failure counters may write; no new retry writes introduced | Unbounded regular-speed display polls during outages; lack of jitter on original offer loop | Read-loop bounded backoff/jitter; nonessential loop stops after 3 failures until lifecycle recovery; booking loop continues capped slow recovery | Synthetic outage rate reduced; not a measured production rate | `src/lib/readLoop.ts:22–44`; `src/lib/requestTimeout.ts:26–44`; `src/services/pushRepairCoordinator.ts` | No global circuit breaker on Accept/Reject/OTP/payments; native ACK backoff retained |

## Requests per online worker per hour — estimates, not observed throughput

Default case: native app, Home mounted for the hour, successful empty booking polls, eligible training config, no active job, no navigation/resume/FCM/booking/payment events. Rates omit one-off startup bursts and Auth-refresh traffic (depends on actual token expiry). No Next Booking traffic: `NEXT_BOOKING_LIVE_ENABLED=false` (`src/lib/nextBooking.ts:2`). No HomeToday traffic: component is not currently mounted on Home.

Healthy foreground fixed-rate estimate:

- Offer backup: 360.
- Health status + saved slots: 120 (two reads each minute).
- Public update decision: 60 (`src/lib/updateRuntime.ts:7`).
- Priority + rating: 24.
- Training config: 12.
- JS heartbeat: 2.
- Native push health: 20.
- Native periodic heartbeat: nominal 4, Android may defer it.
- Total: **642/hour**. Existing pending-bank polling previously added 120, giving **762/hour**. Prepared Home removes that increment, so pending-bank scenario improves **15.7%**. A ready/no-bank worker already had no minute bank polling, so no fixed foreground saving is claimed for that case; event duplication/payload improvements still apply.

| Online workers | Before: pending bank, foreground | After: foreground | Before: hidden native, nominal | After: hidden native, nominal |
|---:|---:|---:|---:|---:|
| 1 | 762 | 642 | 278 | 124 |
| 10 | 7,620 | 6,420 | 2,780 | 1,240 |
| 50 | 38,100 | 32,100 | 13,900 | 6,200 |
| 100 | 76,200 | 64,200 | 27,800 | 12,400 |

Hidden-native before: 120 offer polls + 120 health/slot + 12 training + 2 JS heartbeat + 20 push health + nominal 4 native beats. After: **120 required native offer polls + nominal 4 native beats** (55.4% reduction in this modeled, hidden-document case). Browser-hidden candidate has zero periodic traffic from these loops; browser SDK/Realtime and unrelated services are not counted.

Caveats: native WebView visibility can differ from OS foreground; the candidate explicitly handles native foreground for changed loops. Realtime frames, delivery ACKs, native open/resume/boot/FCM, retry/failure writes, initialization, screen navigation, detail/history pages and authentication refresh add variable traffic. Removing every background booking poll would save more, but is **not safe without device/dispatch evidence**. Offline availability already disables the offer hook; previously assigned scheduled work stays on independent active-job/native paths. This does not invent an offline new-offer acceptance path.

### Synthetic count proof

`useBookingPollingLoad.test.tsx` checks exactly **360** calls during a half-open 3,600-second healthy online interval, then zero additional calls after availability switches OFF. `readLoop.test.ts` checks 20/40/60-second failure delays, native 30-second backup, hidden-browser/network-offline pauses, no overlapping reads and disposal. `workerDisplayRefresh.test.ts` checks two observers sharing one channel and unchanged heartbeat fields producing no extra reads, including default replica identity snapshots. These are simulated schedules, not a production load test.

## Shared backend / Admin handoff — not installed here

1. Investigate the actual timeout SQL/request IDs and connection/compute saturation; correlate Admin/User/Worker request sources before assigning blame. Cumulative statistics cannot supply an incident window or explain every connection timeout.
2. Profile `admin_pending_cash_settlements`, wallet/reporting joins and high-volume workers/ratings lists; use representative read-only plans and existing index inventory before changing indexes. Do not run `EXPLAIN ANALYZE` on write statements.
3. Presence snapshots: current hosted job 13 runs every 5 minutes. Measure row volume, retention and whether unchanged snapshots are necessary. Do not remove auditing/dispatch evidence without owner approval.
4. Current jobs 16 (dispatch-pending) and 17 (scheduled alerts) are **inactive**, and watchdog/no-ACK dispatch jobs also remain paused. Preserve the ten-minute dispatch contract; do not resume any paused dispatch job as a “performance fix.” A separate approved integrated delivery gate is needed.
5. Keep heartbeat receiver ownership/account verification; jointly coalesce identical native/JS open/resume/FCM heartbeat work only after defining reason-specific evidence and freshness. Retain boot/push reachability and ACK/reconciliation.
6. Adopt verified-device registration contract only through Admin installation; unchanged-token writes are already prevented client-side. Do not replace server comparisons with a persistent local “healthy” flag.
7. Add compatible own-session summary/paginated endpoints where exact historical totals currently require a complete ledger. Preserve destination snapshots, claims, ordinals, balances, commissions and historical providers. Do not add another payout engine.
8. Audit shared cron overlaps: hosted jobs include notification-health recomputation every 5 min, FCM keepalive every 30 min, several one-minute diagnostics and payout recovery jobs. Inspect actual definitions/durations before coalescing; retain financial recovery and original timing.
9. No heartbeat/offer endpoint deployment, SQL migration, index change, credential/config change, scheduler change, account reset or financial action is included in this candidate.

## Remaining improvements deliberately not claimed complete

- Bank enrichment and standalone V2 programme readers still issue separate calls on AccountDetails. A shared account-keyed status contract/cache is a larger precedence change; no historical fallback or current readiness promise was altered here.
- Legacy complete-payout reader remains in Bookings because it supplies displayed mapping/amount information. It has pagination and completeness failure, not small-screen “show more.” Requires compatible Admin summary/mapping contract before removal.
- Bookings’ loaded-rating timer remains 30 seconds, visibility-gated. Native-only visibility and event coalescing are further candidates after device tests.
- Auth SDK and native foreground/periodic refresh ownership were audited, not rewritten; no OTP/session policy change.
- Some required channels remain connected in background for delivery. “Stop unnecessary polling” does not mean disconnect required live offer/active-work subscriptions.
- Native heartbeat/boot/FCM overlap remains pending coordinated semantics/device testing, not silently removed.
- Public update checks remain once/minute foreground. Weakening update freshness was not needed for this change.

## Verification / release status

Verification results are recorded in `VERIFICATION.md` after completion. All new behavioral checks use isolated fixtures and mocked providers; browser checks block auth/REST/function traffic. Physical Android delivery, production request reduction, production DB recovery and actual deployed client adoption remain unverified.

**Prepared ≠ deployed.** Publication/deployment is pending the owner's approval. BulkPe production verification stays OFF; Cashfree routing, booking acceptance/rejection, OTP, approval, existing ten-minute scheduling guards and the pending reset are unchanged. No APK or payment was produced.

## Rollback and post-approval measurement

Rollback only the client changes to the audited base; no database rollback or history restoration is required. Do not reset financial records or worker IDs. Before publishing, exercise isolated physical Android open/background/kill/resume, push delivery, duplicate taps, reassignment/cancellation, scheduled ten-minute offers, unchanged/rotated token and bank/payout event refresh. After an approved deployment compare identical endpoint/time windows and online-worker counts, including p95 delivery/recovery latency and request/SQL volume; roll back if required-offer recovery or availability accuracy worsens. Keep paused backend jobs and production verification switches unchanged.
