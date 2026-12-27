# Final Worker browser integration — Admin 4bfaac0b

Continues Worker ecebcdc7 / verification 64b16e23. Source integration ready; production remains NO-GO pending staging, signing, physical evidence and coordinated Admin release approval.

## Remaining source integration

- `src/lib/verifiedDisplayOffer.ts` is byte-identical to Admin `docs/acceptance-phase3-20261227/integration/worker-verifiedDisplayOffer.ts` at 4bfaac0b.
- Browser uses the existing authenticated Supabase client and exact `get_my_offer_snapshot(p_booking_id, p_booking_request_id)` JSON `rows` / `server_at`; no raw-table or local-clock fallback.
- Exact request, booking, committed offer ID and generation, pending/unassigned state, scheduled prealert and absolute deadline checks are retained. Full request elapsed time plus the existing precision margin are deducted; countdown remains monotonic. Invalid/unavailable responses stay non-actionable and subsequent delivery/polling can retry.
- Android bridge branch is unchanged. All `android/` files, `bookingActions.ts`, `useActiveJob.ts` and `activeSnapshot.ts` are unchanged versus ecebcdc7.

## Admin source compatibility

Read-only checkout confirmed Admin 4bfaac0b, consolidated SQL, supplied adapter, current owner checklist and review corrections.

- Reader is SECURITY INVOKER with existing RLS, exact own-worker filtering and authenticated-only execution. No Worker-supplied worker identity.
- Atomic reassignment remains Admin-owned: expected-worker/ownership checks under lock, transaction permit, conditional reset and rollback on failed reset; post-commit redispatch. Worker current-job reads and assignment recovery use current bookings.worker_id/status, not historical accepted request rows.
- Assignment-write safeguards and manual/service wrapper convergence add no Worker mutation endpoint or status requirement. Full hosted writer/trigger coverage remains an Admin release gate.
- Committed-offer notification restrictions, exact generation and immutable expiry remain compatible with pre-display validation and existing coordinator deduplication. Unknown-delivery quarantine is not interpreted as success or permission to resend.
- Existing acceptance signatures/codes, V2 no-downgrade policy and own-assignment recovery remain unchanged. Ordinary 60-second offers are server configuration, never a new client window.

These are source-contract comparisons, not certification that Admin SQL/functions are installed or that staging FCM works. No SQL/functions copied into deployment paths or executed.

## Focused verification this turn

PASS: 78 tests in seven suites (`verifiedDisplayOffer`, `verifiedDisplayTransport`, `acceptanceP0`, `acceptanceResponse`, `offerCoordinator`, `bookingAlertFallback`, `fcmRouting`); includes the existing 120 synthetic acceptance invocations and 120 snapshot checks inside tests. Build log after source changes: build OK.

Transport tests cover JSON time without a CORS Date header, incorrect device clock, exact RPC inputs, missing reader/permission, invalid time, closed/reassigned/ambiguous/stale snapshots, offline retry, account switch, elapsed-time deduction and unchanged Android routing. A parameterized fixture initially passed an empty array as zero arguments; corrected the fixture to retain each array as a named rows value before the passing run. No application behavior was weakened.

No full audit, full regression, native rebuild, APK/AAB, physical tests, live authenticated calls, production data writes, deployment, signing changes, publication, distribution or force-update activation. Physical tests: NOT RUN.

## Wait for owner inputs

- Approved isolated staging backend and separate Firebase configuration, synthetic workers, verified payment/payout/notification safeguards and dedicated phones.
- Original matching signing material through private configuration; public Play enrollment/certificate evidence and highest uploaded version code.
- Coordinated Admin hosted/full-chain readiness and explicit release approval.

The browser candidate requires the additive Admin reader to be installed in the approved target. If absent, display fails closed; Android does not use this reader. Do not publish the browser integration before coordinated target readiness.
