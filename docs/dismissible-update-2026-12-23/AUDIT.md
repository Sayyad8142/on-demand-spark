# Force Update audit and minimal modification — 23 December 2026

## Result and authority
Existing mandatory screen retained: same CSS, title/content, icon, Update Now and support. Only top-right disabled X and progress bar added. X unlocks after monotonic three seconds. Dismissal is memory-only for one foreground session, not stored across reopen. Genuine background-to-foreground/cold launch restarts; focus, periodic replies and network reconnect do not undo dismissal. Android Back/Escape retain their old mandatory behavior; X is the requested dismissal path.

Update rendering no longer early-returns in AppInner: normal router and booking screens remain mounted. Offer, active booking, protected OTP, unknown booking state and critical operations defer the prompt. Cancellation/OTP reminders also take priority. No changes to availability, notifications, OTP authorization, commission, earnings, payout allowance/settlement or Smart Payout.

## Confirmed causes
- `src/App.tsx` previously returned only ForceUpdateScreen for force mode, unmounting the normal route tree. AppInner hooks remained, but route-owned booking subscriptions/initialization could disappear.
- `updateRuntime.ts` refused new web acceptance and device claim for fresh enforceable force replies.
- Native BookingAlertActivity/BookingOverlayService called MandatoryUpdateGate at tap time; it performed Admin and Play lookups and refused Accept. Shim now always permits reaching original authoritative booking RPC, without network delay. Booking identity/expiry/claims remain unchanged.
- `useUpdateDecision` previously had no mandatory per-session dismissal.

## Read-only backend evidence
Live Worker Android configuration: force, latest 10.0.11/build111, minimum111, active. No configuration changed. Public update RPC remains unchanged; no migration/deployment.
Read-only definitions of dispatch eligible workers/count use availability, connection freshness, communities/services and slots, not minimum APK. Function scan found no version gate in accept_booking_authoritative, try_accept_booking, try_accept_booking_v2, reject offer paths and dispatch_booking. A version-field match in log_dispatch_reachability is diagnostics, not proof of assignment exclusion. This is evidence about inspected SQL only, not a complete certification of deployed Admin Edge dispatch or unseen older-client compatibility.
Recovered heartbeat source stores version metadata and keeps existing identity/connectivity behavior; not edited or deployed. Actual hosted Edge parity and physical FCM/OEM background behavior remain unverified.

## Older APK limitations
Server configuration cannot add a new X/progress UI or remove embedded native gate code. An approved Admin OFF/soft/minimum relaxation can stop older compliant readers enforcing force; it is not changed here and must be checked against each supported binary/store reader. No promise for apps whose RPC/auth/booking contracts are incompatible. Keep supported minimum/account/security restrictions under Admin control; do not bypass incompatible backend authorization.

## Scope
Changes: WorkerUpdateScreen + tests; ForceUpdateScreen; App.tsx; useUpdateDecision + tests; updateRuntime + tests; bookingActionsAuth test; native MandatoryUpdateGate compatibility shim; relevant architecture rules; roadmap; this report/checklist. No payout or core booking mutation code changed.

## Verification
Five focused suites: 61 passed on final changes. Initial full run: all 228 suites / 2,655 tests passed but runner failed on an unrelated payout-voice test teardown that initialized a real Supabase client after localStorage was destroyed. That test now mocks the client; no payout runtime change. Final full result and APK evidence appended after completion. Browser real screen modules with synthetic isolated rendering: genuine HEAD before image; English/Hindi/Telugu locked/ready X and progress, dismissal and fresh launch checked. Fixture only: no actual worker or financial calls. Physical Android NOT RUN.

## Release gates
GO for offline review; NO-GO for production publication/claiming full physical booking verification. Dedicated isolated account/device, old APK inventory, real notification/accept/reject/OTP tests and explicit owner release approval remain. Native change needs a new APK; OTA alone cannot remove old Android gate. No production settings, database, Edge deployment, bookings or payouts changed.

## Version and environment
Debug-only staging uses 10.0.13-update-debug / 113; production source metadata remains 10.0.12 / 112. Native installed-version reads use package metadata; browser fallback remains production. APK uses existing production connections, not isolated financial data. Do not raise live minimum for tests. No Git branch/PR operations were performed because the platform owns branch synchronization; focused changes are saved in the current agent branch.

## Other findings and explicit limits
The existing mandatory UI actually uses its current white/green download and button tokens; screenshots preserve those exact colors instead of redesigning it as pink. The added progress uses existing primary pink. The separate old UpdateGateRules parser remains unused by the shim; no shared-contract generation refactor was attempted. Server authorization/security and store validity still apply; removing a local update refusal does not mean every ancient APK is compatible.

The earlier completed native exploration result described older code; current native push/booking files were read directly and are preserved rather than applying unrelated queue/ACK/cancellation changes. No instructions or operations from that old snapshot were adopted.

126 booking/OTP/offer/payout/earnings/heartbeat/native notification files matched the prior revision byte-for-byte (`PRESERVED.json`). Global heartbeat remains in AppInner; route-owned realtime/polling now remains mounted behind the recommendation instead of being replaced by the force early-return. Native FCM receiver, notification builders, overlay/activity action code and background workers were not edited. OTA stays OFF. ADB confirms no connected phone.

The current live update minimum is below this debug build, so it does not demonstrate a real production force decision on launch. Screenshot fixtures render the actual screen with a synthetic force prop and no real account. Production-safe device instructions require isolated financial/booking scenarios; no full real-booking verification is claimed.

Additional existing updateSafety/auth/guidance/native suites: 64 tests passed. These overlap focused suites and are not added together as a unique total. The localStorage teardown correction is a single test-only mock, leaving existing UPI hold and speaker runtime unchanged.

## Audit severity
- High (fixed in candidate): update replacement unmounted the route tree; local web/native update-only checks refused new booking acceptance.
- Medium (candidate fixed): mandatory prompt had no requested dismiss/reset lifecycle.
- Medium (release blocker): older installed native gate and absent physical/hosted-Edge parity verification cannot be solved by this UI alone.
- Low (test infrastructure fixed): isolated voice test initialized a real auth client after test teardown; mocked in tests only.

## Final regression evidence
Full final run: 229 suites / 2,656 tests PASS, exit0 (182.91s). Consolidated focused run: 7 suites / 99 tests PASS. Newest platform build checks report build OK. Browser checks: EN/HI/TE initial disabled X, progress to three, enabled X dismissal; fresh navigation resets; 360px mobile controls; genuine pre-change screenshot. Android compilation/signature/native results pending and will be appended.

## Exact evidence locations
- `WorkerUpdateScreen.tsx:18–28`: monotonic three-second timer, interval stops at completion and cleans on unmount; `:67–70` disabled X; `:88–90` progress.
- `useUpdateDecision.ts:43–64,82–98`: genuine background/foreground reset, same-session dismissal, normal Admin freshness/store/work checks retained.
- `App.tsx:697–705`: no force-mode replacement return; update presentation lives beside mounted app surfaces and yields to offer/reminder signals.
- `updateRuntime.ts:22–25` and native `MandatoryUpdateGate.kt:6–9`: no update-based booking refusal; original callers/authenticated booking RPCs untouched.
- `WorkerUpdateScreen.test.tsx`, `useUpdateDecision.test.tsx`, `updateRuntime.test.ts`, `bookingActionsAuth.test.ts`, `updateBookingContinuity.test.ts`: timer/reset, offer deferral, fresh force/authorized Accept and native no-network shim tests.
- `log_dispatch_reachability` inspected read-only: version is inserted into audit metadata only; it does not choose assignments.

## Approval boundary
No source outside this focused update feature changed except the single unrelated test mock and architecture/task documentation. No changes to source production version, financial functions, worker records, force config, store listing or deployed endpoints. Production publication, any mode/minimum relaxation and physical booking mutations require separate approval.

## Debug APK evidence (appended after build)

`Didi-Now-Partner-10.0.13-113-dismissible-update-DEBUG.apk` — package `app.didisnow.worker`, version 10.0.13-update-debug (113), min SDK 24, target SDK 36, 56,727,561 bytes, SHA-256 `448823a9ed7e7f100e79d25b076b5fe2fd53864fee700f9fa59d5fdeba96b8bb`, signed with the Android Debug certificate only (not a release build). Built from saved revision 138a1c2c; the update screen, decision hook, runtime rule, App shell and native gate in the build workspace are byte-identical to saved source. Android unit tests: 167 passed, 0 failed. Physical device acceptance remains NOT RUN. It connects to production services; do not use it for real completions, bank edits or payouts.
