# Final Worker backend contract — saved revision e1135e71

## Verified in the read-only Worker snapshot

- `payoutV2Status.ts` accepts `cashfree_neft`, `cashfree_imps`, and `razorpayx_imps`; `execution_enabled` is a literal boolean.
- `payoutProvider.ts` maps `razorpayx_imps` to RazorpayX; `payoutTransferMethod.ts` maps it to IMPS. Historical provider/method/UTR remain item evidence, never today's provider selection.
- Both retired handlers return 410 in this revision, matching Admin's staged retirement handlers. There is no extraction-only deployment mismatch in e1135e71.
- `hybridPayoutApi.ts` still calls `get_my_earnings` and retains cursor pagination. No `get_my_earning_summary` or `ledger_revision` consumer exists in this saved revision.

Therefore rail/display compatibility is source-verified, but canonical-summary adoption and oldest-installed-binary compatibility are **not complete**.

## Additive Admin-owned backend contract

`get_my_earning_summary()` takes no worker ID, amount, provider or financial instruction. The own worker session returns one statement-consistent object:

```json
{
  "all_time_paise": 108000,
  "today_paise": 10000,
  "week_paise": 10000,
  "month_paise": 10000,
  "ledger_revision": 4,
  "as_of": "2026-12-23T08:00:00Z"
}
```

Amounts are persisted canonical ledger paise. Failed/held earnings remain earned; reversed earning-ledger rows are excluded. No client recomputation, new ledger, commission change, payout activation or provider-ID input is allowed. Existing `get_my_earnings` remains for the visible history list only.

`get_my_payout_v2_status()` and `get_my_payout_history()` remain backward-compatible. New RazorpayX fields are additive; old Cashfree-only installed versions continue receiving existing fields and historical Cashfree items. `utr` is populated only from confirmed provider UTR evidence, never from generic references.

## Required Worker adoption patch, not applied here

1. Add a strict parser for the six fields above and `getEarningSummary()` to the existing RPC client, with no parameters.
2. Replace summary-card aggregation through `fetchAllCursorPages(getEarnings)` with one `useQuery` for `get_my_earning_summary`. Include the returned `ledger_revision` in invalidation/query state and render all four server totals directly.
3. Keep `EarningsHistorySection` cursor pagination only when history is displayed; never fetch the entire ledger to calculate summary totals.
4. On missing-function errors `PGRST202`/`42883` only, retain the previous summary presentation as a backward-compatibility fallback. Never fall back on permission denial or malformed data.
5. Add fixtures proving one summary RPC, exact integer paise, literal revision, old Cashfree display, RazorpayX IMPS display, no fabricated UTR, and no activation/write call.
6. Test the oldest installed Worker binary on a dedicated device before endpoint retirement or release. Source review is not device certification.

The Admin package does not modify the other project. Worker adoption and device evidence remain development release blockers, not reasons to change live financial behavior.
