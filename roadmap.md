# Worker pre-release defect corrections
- [x] Account-bound bank submission and request locking.
- [x] Server-backed registration routing/recovery; optional post-registration bank step.
- [x] UPI launch, expiry/error and authoritative confirmation recovery.
- [x] Safe photo replacement and remove bundled reviewer login.
- [x] Correct obsolete tests; full regression 3,327/3,327, final safety 103/103, typed adapters 60/60; EN/HI/TE and no-cache recovery browser checks.
- [x] Normal Capacitor synchronization includes App Launcher; shared current-bundle verifier passes. Native compilation/signing/device proof remains external.
- [x] Exact Admin 7cac1a96 contract parity, 36 candidate synthetic tests, read-only hosted checks and fresh PASS/FAIL/BLOCKED report.
- [ ] Worker-facing production release remains blocked by Admin installation/security cutover, provider eligibility and physical Android/signing/Play evidence; production verification stays OFF.

# Final Cashfree NEFT Worker revision
- [x] Registered-worker BulkPe contract integration; manual/scanner alternatives retained, real creation/confirmation OFF.
- [x] BulkPe: 112 affected synthetic tests, account-pinned transport, finite visible polling, multilingual 1280px/360px browser checks and release evidence.
- [ ] BulkPe activation waits on Admin backend installation/security gates, provider eligibility and physical Android tests.
- [x] Optional Scan / Manual / Skip; preserve OTP, recovery, local scanning and leading-zero validation.
- [x] Remove active verification/UPI and client beneficiary controls; update bank management, Profile and Earnings in en/hi/te.
- [x] Adopt byte-identical Admin c9958e80 lifetime policy/worker schemas; no duplicate financial engine.
- [x] 189 affected tests; multilingual desktop/394px/360px journeys; production web bundle 10.0.20 (120); source checks clean.
- [ ] Admin-owned backend installation/activation: requires complete secure bank reader/writer/encryption cutover, integrated financial gates, fresh recovery evidence and authenticated Cashfree sender readiness. Admin report confirms incomplete/unactivated candidate; other-project source is read-only here.
- [ ] Signed Android installation/publication: matching release signing key, confirmed Play maximum and physical-device environment unavailable here. No replacement debug key used.
