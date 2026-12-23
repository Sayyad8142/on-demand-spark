# Final Worker handoff — Admin Phase 3 / Worker 63f1307c

Verified read-only on 23 December 2026. Admin accepted package: e2b1da5e. Worker snapshot: 63f1307c. This handoff changes no Worker project files, production SQL, financial flags or provider configuration.

## Verified and still pending

`src/lib/payoutV2Status.ts` supports `cashfree_neft`, `cashfree_imps`, `razorpayx_imps` and literal `execution_enabled`; absent provider-neutral execution falls back only to the legacy Cashfree boolean. `payoutProvider.ts` and `payoutTransferMethod.ts` preserve explicit provider/method presentation. `hybridPayoutApi.ts` retains old RPCs and exposes a confirmed bank reference only with paid status and paid_at evidence.

No `get_my_earning_summary` or `ledger_revision` consumer exists in this saved Worker source. `createHybridPayoutClient` still has getSummary → get_my_payout_summary and getEarnings → get_my_earnings; `usePricingEarnings.ts` requests the existing payout summary and a history page. Do not describe this revision as having adopted the canonical earning summary. The dismissible update screen is outside this financial verification and was not retested here.

## Exact additive earning-summary contract

Authoritative staged definition: `sql/010_worker_contract.sql`, public.get_my_earning_summary(). Call with no arguments; authenticated worker identity resolves through worker_id_for_login, never a client worker ID.

```json
{
  "contract_version": 1,
  "worker_id": "11111111-1111-4111-8111-111111111111",
  "generated_at": "2026-12-23T09:35:00Z",
  "timezone": "Asia/Kolkata",
  "ledger_revision": 4,
  "all_time_paise": 108000,
  "today_paise": 10000,
  "week_paise": 10000,
  "month_paise": 10000
}
```

This is a synthetic example. **The timestamp field is generated_at, not as_of.** The earlier e1135e71 handoff example incorrectly used as_of; this document supersedes that example. Amounts and revision are nonnegative safe integers, not INR floats or numeric strings. Totals come from the canonical persisted worker_earnings rows, exclude reversed rows and future completion times, and use IST day/calendar-week/calendar-month boundaries. Failed/held earnings remain earned. One statement supplies all totals and the same ledger revision. No new earnings ledger or revised commission is introduced.

The Worker project must:
1. Add strict parseEarningSummary and getEarningSummary() to its existing client. Reject malformed data, wrong identity, unsupported contract version/timezone, unsafe amounts/revisions and invalid generated_at.
2. Render summary-card all-time/today/week/month directly from this one RPC. Keep history pagination only for the history the worker opens. Do not load every earning page to calculate cards.
3. Keep identity-bound query state, invalidate on relevant earning/payout updates and foreground refresh, and retain ledger_revision with the displayed totals. Clear old worker data on account change/sign-out.
4. Use legacy presentation only for definite missing-function responses PGRST202/42883. Permission errors, malformed results and network failures must show unavailable/retry, not silently recomputed totals.
5. Preserve current/historical provider separation: today's provider comes from the status RPC; individual history provider/method/UTR comes from that item's server evidence. Never substitute today's provider for old Cashfree payouts or invent UTR from a generic reference.
6. Preserve all installed Cashfree-only fields and endpoints until oldest-supported Android evidence is approved. No Worker action may switch providers, create beneficiaries, send payouts or enable RazorpayX/UPI/Smart Payout 2.0.

Required tests: one summary RPC and zero all-history paging for cards; exact integer paise; consistent revision across four totals; missing-reader fallback; denied/malformed/network responses; account changes; Cashfree-only and RazorpayX status fixtures; genuine versus absent UTR; historical Cashfree items after a provider switch; zero financial writes. Repeat with actual staged backend responses in the isolated environment, then on the oldest supported and current physical Android builds.

## Delivery boundary

The cross-project tool provides a read-only snapshot, not a write or message channel. This document is the final self-contained contract for the owner to provide in the Worker project's pending task. Delivery into that project and its completed revision cannot be certified from this Admin chat. Re-check the Worker revision after adoption; source-level compatibility is not a physical-device pass or hosted backend certification.