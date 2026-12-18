# Service-specific pricing metadata: production installation report

## Result

**The explicitly approved read-only metadata correction is installed. GO for this controlled installation; NO-GO for application release.** No app publication or mandatory update was activated. Only `worker_pricing_private.my_pricing_v1()` changed; no booking, worker, financial or pricing records were created or modified.

The approved `../001_metadata.sql` was submitted verbatim, including its original preparation comment and transaction guards. The generated migration is `supabase/migrations/20261218082355_304bbaf8-1410-430f-ac9b-5b21e62b4b5f.sql`. Its bytes exactly match the approved SQL; SHA-256 `12df6aca4300e58906e2a30643e790df1ba3255bc07485e961de89dd5af4eaf0`. The migration tool reported successful completion. The post-installation audit ran at 2026-12-18 08:24:31.635838 UTC, with a separate privacy/metadata audit at 08:25:13.358821 UTC.

## What changed and why

The original read-only catalogue described all slot adjustments as scheduled-only, whereas the production booking-pricing trigger already applies Maid adjustments to instant and scheduled bookings and Bathroom Cleaning adjustments to scheduled bookings only. Each associated active community now receives:

```json
"slot_adjustments_by_service": {
  "schema_version": "service-slot-applicability-v1",
  "maid": "instant_and_scheduled",
  "bathroom_cleaning": "scheduled"
}
```

All legacy response fields, old blanket applicability/discrepancies, response version, price arrays and signed adjustments remain unchanged. The revision hash naturally incorporates the additive field. The previously prepared Worker screen prefers the new metadata; no service selector was restored. Only qualified services appear, with compact notes above the two-line slots; zero/inactive adjustments stay hidden. After-commission figures remain estimates, never a promise or a new payout entitlement. Independent installed Worker/User/Admin interactive compatibility is not certified without authorized sessions.

## Production compatibility and privacy evidence

Pre-installation state is recorded in `PREINSTALLATION.md`; all four dependency fingerprints matched the captured definitions before installation. After installation:

| Check | Result |
| --- | --- |
| New private reader MD5 | `8fd571895f069997c30482a904525eb5` — matches tested SQL |
| Reader ownership, volatility and security | postgres, STABLE, SECURITY DEFINER — preserved |
| Reader search path | `pg_catalog, public` — preserved |
| Public wrapper MD5 | `a9cea8371b4f4c8fdca3c65aacd54d34` — unchanged |
| Booking-pricing trigger MD5 | `ef4a0fc0a61ab4ec54e557a563690a2e` — unchanged |
| Payout-core MD5 | `c48fceffca89d3195687c4ab7e5fdfa8` — unchanged |
| Anonymous wrapper/reader execution and private-schema usage | false — no widening |
| Authenticated wrapper/reader execution and private-schema usage | true — preserved |
| Supplied worker/community parameters | none |
| Missing/ambiguous identity guards | present and unchanged |
| Associated active-community boundary and active-slot filter | present and unchanged |

Live PostgREST checks: anonymous request **HTTP 401 / 42501**; anonymous-key bearer request **HTTP 401 / 42501**; invalid-token request **HTTP 401 / PGRST301**. All returned no worker pricing data. A direct RPC invocation through the read-only audit caller also refused execution (`42501`); that is restricted-caller verification, not a legitimate worker-session test. No production auth claims were simulated and no credentials or grants were altered to enable testing.

Active pricing row counts match before/after: Maid 49 (14 positive, 13 negative, 22 zero); Bathroom Cleaning 29 (17 positive, 12 negative, zero zero-valued rows). The installed SQL has no pricing-row writes. Actual charges, commission/earnings calculations, dispatch, qualifications, saved hours, OTP and payouts remain untouched.

## Tests and Android

After installation, **34 focused tests across four files passed**, including the 10 exact-SQL installation/rollback/privacy/booking-pricing scenarios plus parser, estimate and Availability regressions. This is offline execution of the exact installed SQL, not a real worker RPC response. The preceding clean full suite remains **214 files / 2,020 tests**, exit code 0; no frontend or business-rule code changed during installation. The platform reports `build OK` after installation.

The preceding Android debug compilation and **21 suites / 160 native tests** passed; all **109 synchronized assets** and **108 packaged non-.gitkeep dist files** matched. The prepared debug APK is unchanged by the database-only installation: version 10.0.10 / build 110, SHA-256 `aefc692ae7049ced173bd7e5292c92e32a95860ee2a0bd5b1c1418febcf590b1`. No new APK or release build was needed for this metadata-only installation. Use only an authorized separate test device/profile; do not uninstall a production app or overwrite one signed differently for the test.

The previously delivered before/after and en/hi/te 320px screenshots use synthetic intercepted responses rendered in the actual app. They are not authenticated production screenshots. Maid-only, Bathroom-only, dual-qualified, day-edit/save/reopen, community selection, large-value wrapping and reconnect scenarios passed in that harness.

## Outstanding checks and rollback

No legitimate worker or Admin session is available here. Physical Android/WebView tests remain unavailable. Still required before release: authorized Maid-only/Bathroom-only/dual-worker response comparison, community changes, Admin catalogue/availability smoke tests, and Android period-independent slot display, languages, offline recovery and background/resume. No real bookings, payouts or beneficiaries may be created for these checks.

The isolated `../ROLLBACK.sql` is prepared and guards the installed reader fingerprint before restoring only the original reader. No compatibility or security failure requiring rollback was found, so rollback was **not executed**. A future failure requires examining current fingerprint drift before restoring the reader.

The migration introduced **zero new advisor findings**. **190 pre-existing findings** remain outside the approved scope (RLS policy gaps, extensions/materialized views, function execution advisories, auth settings and a database patch advisory); no unrelated remediation was applied.

Changed in this installation request: the generated migration, `roadmap.md`, `../VERIFICATION.md`, `PREINSTALLATION.md`, this report and the recorded anonymous access results. No authored app code changed. A final saved commit is appended to the exported report. GitHub PR creation is unavailable without a GitHub API connection; no repository merge was performed by the agent.
