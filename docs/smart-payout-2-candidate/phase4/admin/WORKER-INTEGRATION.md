# Joint Admin/Worker handoff — Phase 3

Single authoritative response: **smart-payout-worker-v2**. Approved business policy: **smart_booking_v2**. Proposed canonical RPC remains `get_my_smart_payout_contract(p_booking_cursor bigint, p_payment_cursor uuid, p_limit integer, p_revision text)` with the Phase 2 defaults. No new contract version or alternate payout engine is introduced.

## Exact provenance and compatibility result

Admin base: `86b133de`. Worker read-only snapshot: **cccf5462**. Uploaded Phase 2 Worker handoff and fixture archive were inspected. The snapshot still defines `contract_version=worker-smart-payout-v2.1` in `smartPayoutAdmin.ts`, then maps into `smart-payout-proposal-v1`. It does **not** yet consume the final Admin v2 envelope. A test against that exact adapter rejects the active Admin v2 fixture as incompatible. The Worker's uploaded handoff describes the earlier Admin package, not the final Phase 2 shared response. Therefore direct joint adoption is NO-GO, not falsely certified.

The proposed `worker-adoption/adapter.ts` consumes the unchanged shared v2 definition directly. It is an adoption overlay, not a new API. Tests exercise the actual Worker adapter as received and the overlay separately. The full seven-category response remains available; do not collapse returned, manually settled or reconciliation-pending money into four legacy balances. Do not feed v2 replies through the legacy parser or manufacture worker IDs, timestamps, missing membership or bank eligibility.

## Self-contained files in the handoff

- `shared-contract/worker-v2.schema.json`: exact Phase 2 JSON Schema, draft 2020-12.
- `shared-contract/sharedFinancial.ts`: exact `src/lib/smartPayoutPhase2.ts`, including Zod schema, semantic validator and boundary helpers. Its only external dependency is **zod 4.1.12**. No dangling `src/lib` path is needed.
- `shared-contract/fixtures.json` and all individually named original JSON fixtures: copied byte-for-byte from Phase 2; existing inactive/spec-only fixtures are not edited.
- `shared-contract/adapter.ts`: proposed monotonic lease/account/page adoption adapter, importing `./sharedFinancial` beside it.
- `shared-contract/WORKER-INTEGRATION.md`: this document, superseding the older path-dependent instructions.
- `shared-contract/active-synthetic/`: 19 explicitly labelled synthetic response fixtures plus `preview-context.json` and a manifest. Feature flags inside them are fictional UI states, not authorization to call a hosted service.
- `worker-reference/smartPayout.ts` and `smartPayoutAdmin.ts`: exact cccf5462 files for reproducible comparison, **not installation replacements**.
- `package.json`: pins zod and declares development-only tooling for the isolated package. `MANIFEST.json` inventories every file/hash. The handoff includes all Phase 1/2 SQL, canonical claim evidence, native harness and injected sender/webhook/passbook dependencies referenced by those packages.

## Adoption steps in the Worker project, after review

1. Place `sharedFinancial.ts` and `adapter.ts` together in a candidate-only folder; use the pinned Zod version. Keep the existing live payout UI untouched.
2. Replace the candidate's old envelope adapter with `adaptWorkerV2`. Render the retained-experience state when inactive, missing, incompatible, expired, uncertified or account mismatched. Do not change normal builds to call the proposed RPC before separate approval.
3. Establish `account_key` only from a successful own-session authenticated reader. Bind the response/cache to the actual current Supabase session; clear on logout, session replacement or account change. The key is opaque, not worker identity or a secret.
4. Use the server next-booking plan. At count 3 it is daily; at 10 weekly. Original booking 3 is instant, 10 daily. `bookings_before_weekly` is `max(0,10-count)` even before three bookings, not the legacy constant 7.
5. Use `summary` as global exclusive totals, never sum payment attempts. Preserve `bookings[].plan` as original classification and `settlement_route` as execution plan. FULL payment membership is valid even when its bookings are absent from the loaded booking page. The v2 membership intentionally does not repeat classification: do not infer it from today's route; fetch the booking history for an original classification label.
6. Send the first revision with subsequent cursors. A revision change discards/restarts pages. Same revision may have a later server fetch time; keep the earliest response lease, never extend it during pagination. Payment UUID cursor is stable keyset order, not chronological order. Server/session resolution binds every page; cursors are positions, not authorization secrets.
7. Use monotonic elapsed time. Pending approval, unknown, processing and held originals have no credit countdown. A processing timestamp means initiation eligibility, never guaranteed bank credit.
8. Render all seven summary categories; current Worker presentation needs explicit returned/manual/reconciliation support. Safe status labels and reason codes must not expose Admin notes or internal provider evidence.
9. Run shared fixtures and genuine two-account staging tests before adoption. The proposed overlay is tested here, but is **not installed in the Worker project** and no APK, physical device or hosted session is certified.

## Synthetic active states and sidecars

Active fixtures cover instant/daily/weekly, daily Cashfree without UPI authorization, mixed daily/weekly, same-Saturday combined membership, bank upgrade, pending approval, unknown, returned, owner protection, historical uncertainty, account switching, expired elapsed lease and same/changed page revisions.

Grace and notification previews are **sidecars, not additional Worker RPC fields**. The strict v2 contract has no grace deadline or notification-event array. Adding unapproved fields would break its strict schema. Sidecars demonstrate approved/unapproved fictional grace without changing server bank eligibility; live grace/reminder integration and a future notice source remain owner decisions. They never activate hosted features, send messages or imply production grace approval. The original bank plan requires all existing acceptance/readiness checks. Notification sidecars cover 14 message states with synthetic event IDs, account binding, ordering and expiry, and delivery always false.

## Remaining limitations

Existing SQL certification still requires a reviewed historical source adapter. Its selected-schema harness does not prove historic classifications from current bank details are correct. Canonical destination matching and full restored lifecycle remain separate gates. No contract version bump solves those evidence gaps.