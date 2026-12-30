# Worker master optimization and release

## Coordinated operational reset

- [x] Read Admin's exact 30 December handoff and inspect the installed functions; the operational-state RPC is absent. Preserve the optimized baseline and existing behavior.
- [x] Prepare a dormant strict operational-state adapter with account-lifetime fencing, bounded requests and in-flight deduplication. No production caller or archive inference.
- [x] Verify 22 adapter cases and full regression (3,471 tests / 302 files, zero failures), production build and typecheck; deliver the consolidated Admin handoff.
- [ ] Admin must install and verify the archive/current-session, uniqueness and current-bank verification boundaries, including generation and registration contracts, before runtime identity replacement and coordinated publication.
- [ ] Native generation clearing and physical old-session/new-registration notification acceptance wait on the same installed contract and authorized device checks. Do not execute the reset here.

- [x] Preserve accepted cleanup, compressed service assets, authenticated diagnostic separation and production/financial/security/recovery evidence; baseline `505877c3` contains the earlier optimization work.
- [x] Correct account/logout/token races, outage display safety, duplicate financial refreshes, pagination, availability/OTP prerequisites and nonessential native-background displays; preserve 10s/30s recovery and scheduled dispatch contracts.
- [x] Clear 55 known npm advisories across the baseline dependency graph with compatibility-tested updates; preserve Capacitor 7. Final registry scan: zero. OSV: no known findings for 112 resolved Android coordinates.
- [x] Release-final web tests 3,430/3,430 (300 files), native 195/195 (27 suites), automated compilation, all four web build modes and unsigned ARM64/ARMv7/universal/AAB verification pass. Scoped lint: zero errors, 11 warnings.
- [x] Correct manual Android CI to use declared Node/Bun engines and frozen Bun lock; safely clear obsolete generated assets before repeated isolated packaging.
- [x] Prepare consolidated Admin security/load handoff, exact ignore entries and native/signing checklist outside the source repository.
- [x] Final 20-run browser comparison and 360/1280px checks passed; web publication of 998058b4 was requested.
- [ ] Confirm the live site serves 998058b4: at last check it still served the previous 505877c3 build.
- [ ] Shared security remediation requires coordinated Admin changes: active `flats`/`app_config` exposure findings and seven warnings remain unchanged; no shared backend modifications or suppressed findings.
- [ ] Native release waits on authorized signing, Google Play's confirmed highest accepted code and physical notification/OTP/OCR tests; zero devices were connected. BulkPe/provider activation remains a separate gated release, OFF.
- [ ] Platform-managed `.gitignore` requires the owner to add the supplied entries; keep generated reports and packages outside source.
- [ ] GitHub PR/provider-main confirmation requires an accessible GitHub API connection; none was available here. No merge was performed.
