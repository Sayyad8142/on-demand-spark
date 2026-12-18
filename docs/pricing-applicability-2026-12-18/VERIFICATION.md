# Service-specific pricing information — 18 December 2026

## Decision and production status

**The owner-approved exact SQL was installed successfully on 18 December 2026. GO for the controlled metadata installation; NO-GO for release until live authorized-session and physical-device checks are completed.** Only the private read-only pricing reader changed. No pricing rows, working hours, worker qualifications, charges, earnings, payments or payouts were changed. No publication or mandatory update was activated. See `production/INSTALLATION.md` for post-installation evidence; the sections below retain preparation methodology.

The installed production script is `001_metadata.sql`; the isolated rollback is `ROLLBACK.sql`; `PRODUCTION-VERIFY.sql` provides SELECT-only post-installation checks. Original definitions are captured in `BEFORE-reader.sql`, `BEFORE-wrapper.sql`, `BEFORE-booking-trigger.sql`, and `BEFORE-payout-core.sql`. The script modifies **only** `worker_pricing_private.my_pricing_v1()` and retains the public parameterless `get_my_service_pricing()` wrapper, existing SECURITY DEFINER boundary, STABLE volatility, fixed `pg_catalog, public` search path, function ownership and grants. No table, policy, trigger, price calculation or grant is modified.

## Production audit and root cause

The read-only catalogue still returned `slot_adjustments_apply_to: scheduled` for every service and an `instant_slot_adjustment` discrepancy describing scheduled-only application. The actual production booking pricing function was updated independently and no longer agrees with that blanket metadata.

The fresh production definition of `public.enforce_booking_flat_size_and_price()` confirms:

- Maid scheduled bookings use the validated scheduled half-hour; instant bookings use the current IST half-hour. Both read the active community Maid adjustment and return the charged amount. Already-paid service-role quotes take their existing protected early return; metadata does not reprice those commitments.
- Bathroom Cleaning reaches the shared adjustment block, which only reads a surge when booking_type is scheduled and scheduled_time/community are available. Instant Bathroom bookings do not get the slot adjustment.
- Negative values are included by the existing pricing calculation; the display must not reinterpret them as extra earnings.
- The trigger is attached BEFORE INSERT to bookings. Its definition is unchanged by the proposed SQL.
- `_create_worker_payout_core(uuid,text)` floors the community commission on the whole booking price. It is unchanged; a standalone slot adjustment after-commission estimate is not an exact promised booking entitlement, particularly with nonzero/fractional commission. The existing signed estimate calculation is retained, with an explicit estimate/actual-per-booking note.

Production active slot rows at the audit: Maid 49 (14 positive, 13 negative, 22 zero); Bathroom Cleaning 29 (17 positive, 12 negative). The catalogue retains its active-only, associated-community and half-hour/range filtering. The frontend hides zero values and displays only services in the worker's existing service_types. No service selector is reintroduced.

## Exact additive contract

Each returned community gets one additional field:

```json
"slot_adjustments_by_service": {
  "schema_version": "service-slot-applicability-v1",
  "maid": "instant_and_scheduled",
  "bathroom_cleaning": "scheduled"
}
```

All old fields, old blanket applicability, discrepancies, slot arrays, price rows, commission, loyalty data, timestamps and response version remain available. The existing revision hash naturally changes because the body gains metadata. The new Worker screen prefers the attested per-service field; an old reply still displays conservative scheduled-only notes. Unknown/partial service metadata is rejected by the strict parser rather than inferred. Old Worker/User/Admin consumers can continue to use the existing fields. Their independently deployed client source/runtime has not been interactively certified here; actual production grants/wrapper and legacy response equality were verified.

Legacy scheduled-only information intentionally remains in the old compatibility fields, rather than rewriting the existing contract for installed applications. The new Availability screen does not display that old discrepancy as a blanket rule.

## Frontend result

The compact notes above the slots now say, for qualified services with visible adjustments:

- Maid Service: Instant and scheduled bookings.
- Bathroom Cleaning: Scheduled bookings only.

These notes are translated into English, Hindi and Telugu and are not repeated in each slot. Each slot retains its bold time range, service-labelled green/up or orange/down estimates underneath, and a consistently aligned toggle. Large values wrap in the text column; the Save button remains above navigation. Community selection, working-hour writes, day editing, Full Day/Remove All, Same for Every Day, eligibility and dispatch are unchanged.

## Compatibility, privacy and rollback

Fresh database inspection verified anonymous EXECUTE on the public RPC is false, authenticated EXECUTE true, anonymous private-schema USAGE false and authenticated private-schema USAGE true. The reader rejects null auth.uid(), missing worker and ambiguous linkage before reading pricing, and only returns active communities whose values match the session worker's communities. No worker ID or community input is accepted. No bank or private ledger records are added to the response.

The production script guards the exact captured fingerprints of the reader, wrapper, booking trigger and payout core. Any intervening edit stops installation. The rollback guards the new reader fingerprint and restores only that original reader; it refuses to overwrite later work. Do not execute rollback before an approved installation. Both installation and rollback run inside a transaction.

| Function | Captured definition MD5 |
|---|---|
| worker_pricing_private.my_pricing_v1() | c0ce090231dabd40b3281d5837f7e6af |
| public.get_my_service_pricing() | a9cea8371b4f4c8fdca3c65aacd54d34 |
| public.enforce_booking_flat_size_and_price() | ef4a0fc0a61ab4ec54e557a563690a2e |
| public._create_worker_payout_core(uuid,text) | c48fceffca89d3195687c4ab7e5fdfa8 |

## Verification results

- Exact captured production functions loaded in isolated PGlite with synthetic records. All 10 SQL tests passed: guarded installation, unchanged legacy fields/amounts, separate communities/commission, active-only and signed slots, anonymous/missing/ambiguous identity rejection, authenticated definer read without raw-table permissions, exact rollback, refusal over intervening edits, Maid instant/scheduled charges, Bathroom scheduled/instant charges.
- New parser and display tests passed: service-specific precedence, disabled/zero/unknown handling, strict invalid/partial metadata rejection and legacy fallback; exact shared availability payload remains unchanged.
- Actual local app, not substituted UI modules, tested through synthetic intercepted network replies at 1280×1800, 320×800 and 360×800, English/Hindi/Telugu. Maid-only, Bathroom-only and dual-qualified screens passed. The 320px flow kept unsaved edits through day switches, did not refetch pricing on day changes, mirrored days, saved seven shared rows, returned Home and reopened with the same saved synthetic hours. Exactly one pricing request per opening was observed; day switches added none. Text/toggle geometry checks passed. No real production request or schedule save occurred. Screenshots are synthetic, not real-worker production proof.
- Production web build, platform TypeScript check, Capacitor sync and Android permission-bundle verification passed. All 109 dist assets byte-match Android public assets; relative chunk references resolve.
- Auth-session tool explicitly refused to mint tokens for the user-managed backend. Real-worker and Admin interactive smoke tests are **not performed**, and credentials were not requested. ADB lists no physical devices. Physical Android/WebView/language/voice tests are **not passed**.
- Initial full run: all 214 files / 2,020 assertions passed, but the process exited with one post-teardown window error from input-otp's uncancelled 0/10/50ms selection callbacks. Only the existing OTP test teardown was corrected to drain those real callbacks while jsdom exists; all 16 focused lockout tests pass. Production OTP code is unchanged. **Clean complete rerun passed: 214 test files / 2,020 tests, exit code 0, no unhandled errors.**
- Native Java 21 / Android SDK 36 compilation passed: `testDebugUnitTest assembleDebug`, 21 suites / 160 tests, zero failures/errors/skips. The first isolated attempt omitted the required verification script; the retry included it and dist, passed the gate, and compiled without bypassing any check. Physical Android remains untested.
- Network-failure/reconnect UI check passed: stale hints disappear on the failed pricing refresh and reappear after online recovery. Full regressions and native compilation are now clean.

## Completed installation and remaining release gates

1. Completed: owner explicitly approved the exact `001_metadata.sql`.
2. Completed: production fingerprints, ACL/search paths and community-boundary definitions matched the captured state.
3. Completed: exact transaction installed and tested reader fingerprint matched. Public wrapper, booking-pricing and payout fingerprints are unchanged. Authenticated live new/legacy reply comparison remains pending; no fake production records were created.
4. Use authorized real Worker sessions for Maid-only, Bathroom-only and both; verify community switches, slots, background/resume, recovery and languages. Check Admin pricing/availability in its authorized app. Test physical Android using a compiled test APK.
5. If installed reader verification fails, restore only this reader using guarded rollback. Publishing and updates need separate approval.

## Modified authored files

`src/lib/servicePricing.ts`, `src/lib/servicePricingDraft.ts`, `src/lib/availabilitySurge.ts`, `src/pages/Availability.tsx`, `src/i18n/locales/en.json`, `hi.json`, `te.json`, `src/lib/__tests__/availabilityScreen.test.tsx`, `availabilitySurge.test.ts`, `servicePricingLive.test.ts`, `src/test/security/pricingApplicability.test.ts`, `roadmap.md`, and this staged audit/SQL package. `src/hooks/__tests__/otpLockoutScreens.test.tsx` has test-only delayed-callback cleanup; generated Android public assets were synchronized. Only the approved private pricing reader was modified in production; the public wrapper, booking pricing and payout functions remain unchanged.

## Android test build and final recommendation

The debug-signed test APK is 10.0.10 / build 110 (existing metadata unchanged), size 56,657,977 bytes, SHA-256 `aefc692ae7049ced173bd7e5292c92e32a95860ee2a0bd5b1c1418febcf590b1`. All 108 non-.gitkeep dist files packaged in the APK match the project bundle byte-for-byte; all 109 synchronized source assets match. Relative chunk references resolve; no stale extra web assets were retained. The APK is not a Play release or upload-signed distribution. Do not install over a production app with a different signing key or uninstall it merely for this test; use an authorized separate test device/profile.

Source implementation commit: `e6a92ad8d2bd1438e6be181d1dc99ca7b2d2c6fd`. Final verification revision is supplied with the exported report. GitHub pull request creation was unavailable because no GitHub API connection was accessible; no merge, publication or update activation occurred.

**GO:** controlled owner-approved installation, offline compatibility/privacy testing, regression verification and Android compilation. **Installed:** only `001_metadata.sql`; post-install reader MD5 `8fd571895f069997c30482a904525eb5` matches the tested SQL. **NO-GO for release:** authenticated Worker/Admin comparisons and physical Android/WebView/language/resume checks remain outstanding. No new security findings were introduced; 190 pre-existing advisor findings remain outside this approved scope.
