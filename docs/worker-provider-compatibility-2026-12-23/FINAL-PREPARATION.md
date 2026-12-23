# Final Worker RazorpayX compatibility preparation

23 December 2026. Worker implementation `ab11f0ac`, completion documentation `0de505a7`. Admin snapshot inspected read-only: `832a137d` (Didi Now Dashboard).

**GO: existing debug APK integrity, offline compatibility and review of the separately staged security package. NO-GO: production release, endpoint deployment or any financial activation.** No app functionality was rebuilt or redesigned. No production database, beneficiary, payout, provider switch, function deployment or publication was performed.

## Compatibility confirmation — precise scope

The Worker source accepts `razorpayx_imps` and a matching optional `provider`, requires explicit `execution_enabled: true` for RazorpayX schedule display, retains legacy Cashfree NEFT/IMPS flags and respects server-owned `bank_eligible`, mode, counters and amounts. Historical provider, requested/confirmed transfer method and genuine UTR remain per-payout fields. Unknown or conflicting answers do not authorize a schedule. Saved bank details do not establish beneficiary readiness or ownership verification.

**Final Admin contract confirmation is pending, not complete.** The inspected Admin `docs/razorpayx-imps-migration-20261223/REPORT.md` explicitly says its sender is mocked transport, live routers are not wired to its controller, persistent sender record/quarantine SQL is missing, and its Worker coordination refers to the older `6cf6fda8` snapshot. Its `WORKER-COORDINATION.md` proposes securing extraction; this Worker has instead retired both legacy endpoints completely. Resolve that mismatch before deployment.

A fresh read-only live function check confirms `admin_private.payout_v2_status` does not contain `razorpayx_imps` or `ledger_revision`. Public earning/summary readers also lack a `ledger_revision`. A text fingerprint is evidence about definitions, not an authenticated sample response or proof of activation. No signed-in financial RPC was invoked.

| Existing live definition | MD5 fingerprint |
|---|---|
| admin_private.payout_v2_status | 76240f066d98ddc96736ae20777c951e |
| public.get_my_payout_v2_status | d213b57f679722769038a747d9abda72 |
| public.get_my_payout_summary | 1cf9d4bc14c797832d630d86a7a1a258 |
| public.get_my_earnings | 0fec6987d018380ee2958eae78f613ae |
| public.get_my_payout_info_v1 | 7ef4b3cf40bf3270ac06c9c0e939e8ad |
| public.get_my_bank_details | a37930901981b4bff34a78d46b73547a |
| public.submit_my_bank_details | 10ff3cd4fa7b4150d3dc7df5f0d37b19 |

`FINAL-ADMIN-COORDINATION.md` specifies the required acknowledgement. It is a handoff, not a claim that the other project was changed or that Admin approved it.

## Legacy endpoint package

Two exact retirement handlers, explicit per-function configuration, an offline executable verifier, hosted verification instructions and safe rollback instructions are packaged separately. Both return 410 without parsing documents, reading credentials, database access, provider creation or logging. Their original unsafe handlers are **not** deployable rollback files in this package. A safe outage fallback is documented instead; never restore the unsafe originals automatically. All **16 fake-request cases passed**; the six-file archive passed integrity inspection and contains no credentials or unsafe originals. ZIP SHA-256: `4fb96b298381fc56a741681ac5b60e54c161948101114d3ee99afe3f9a7bc01d`.

Current source has no active callers of either endpoint. At source revision `72babf44` (10.0.11 / 111), extraction helper definitions invoke `extract-bank-details`, but a source-wide search finds no consuming callers. No `create-worker-payout-account` caller appears. Current scanner uses local recognition and bank changes use `submit_my_bank_details`; signup and explicit UPI save keep their existing RPCs.

Fresh update configuration: Android Worker `latest_version=10.0.11`, `latest_build=111`, `min_build=111`, `mode=force`, active, store-verified 20 December. The debug candidate is 10.0.12 / 112. **Configured minimum is not proof that older installations are retired.** Heartbeat aggregates still report versions below 111, including recent 106, 109, 110 and missing build values (including 7.0.0). Oldest actual supported/allowed installation and every old shipped binary are not certified. Obtain installed/store inventory and hosted invocation evidence before retiring endpoints. Unknown build telemetry is not a numeric build.

## Existing APK verification — no rebuild required

- File: `Didi-Now-Partner-10.0.12-112-provider-compat-DEBUG.apk`.
- SHA-256: `bbd3e339ae91644fc5965bd637fe3b828f56037e6867649dab27be0133a10c45`.
- Size: 56,797,383 bytes. Package: `app.didisnow.worker`. Version: 10.0.12 (112). minSdk 24, targetSdk 36.
- Signature verification passed; Android Debug certificate SHA-256: `a079229ac4e1d6cb8e52b35fe5c1e1896bb6c71578a5ac355185a7aa0a838483`.
- All 839 compared authored files under src, public, native app source (excluding generated web assets), scripts and branding match the retained build workspace. Build-input configuration files were also compared without differences. All 114 non-hidden packaged web files match its final dist.
- Generated web assets currently in the repository are not the APK provenance reference: they predate the isolated synchronization. The retained final build and APK match; authored source matches. No generated files were rewritten for this preparation.
- Documentation-only changes do not require another APK. Filename/checksum distinguishes it from earlier debug artifacts sharing 112. No release-key signing, production distribution or new APK was made.

## Tests and physical evidence

Fresh existing suites: **7 files / 188 tests passed**, covering providers, schedules, retirement handlers, bank submission/local scan, registration and installed UPI collection/hold. Previously accepted full suite remains **228 files / 2,652 passed**, native **167 passed**, compiled synthetic browser **15 checks passed**; their completed logs were reread, not claimed as new runs. No feature code changed this turn.

Physical Android: **NOT RUN**. No connected test phone evidence exists. `FINAL-PHONE-CHECKLIST.md` separates production read-only review from synthetic/isolated financial and booking action tests. No real registration, bank save, UPI save, beneficiary creation, Accept/Reject or completion is authorized by this checklist.

## Remaining blockers and separate production gates

1. Admin must approve exact additive Worker fields and bank status vocabulary, provide Cashfree and RazorpayX own-session fixtures and isolated endpoint evidence, and resolve retirement versus extraction-only mismatch.
2. Canonical all-time/today/month earnings summary and revision-bound ledger pagination are pending. Existing complete-ledger aggregation is conservative but cannot detect every concurrent cross-page financial update. Do not silently substitute a new Worker RPC.
3. Server provider-ID protection, exact current-bank mapping/version and immutable in-flight destinations remain Admin-owned staged work, not installed fixes certified here.
4. Admin sender/controller/router/reconciliation completion, capacity and provider-account/egress verification; Cashfree backup must remain explicit, never automatic. No cutover authorization exists.
5. Old installed-client evidence, hosted bundle backup/config hashes, separate endpoint deployment approval and post-deployment checks.
6. Dedicated-phone acceptance in an isolated environment or interception harness, plus signed release/store-version gates and separate owner approval.

Preserve current ten-per-IST-day allowance, 20:00 IST settlement, commissions, amounts, existing profiles/bank/UPI/history/work eligibility, booking/availability/notifications/OTP, UPI execution OFF and Smart Payout 2.0 inactive. No lifetime or Saturday policy change is proposed.

Git synchronization/branch/PR operations are platform-managed here; no remote fetch, branch switch, PR or merge was performed or claimed. The new revision contains documentation/package preparation only.