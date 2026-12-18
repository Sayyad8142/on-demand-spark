# Availability final UI polish — 18 December 2026

## Scope and result

Continued from `26eee78d4808cbfd496b2bb2da9b4d78ae91342c`. The screen now shows only **Estimated earnings: + Extra · − Less** beside a small information button. Its translated popup explains qualified-service applicability, green extra/orange reduced earnings and after-commission estimates confirmed per booking. The existing tap-started voice guide retains those details, using the same qualified services and current applicability as the popup, including conservative legacy replies.

Compact service-specific slot tags remain, with subtle green/orange backgrounds and readable text. Section and slot spacing is reduced. No service selector was restored.

This request changed presentation, translations, voice wording and their tests only. No database migration, SQL execution, pricing rule, booking eligibility, dispatch, payout, earnings calculation, OTP or security remediation was changed. Nothing was published and no mandatory update was activated.

## Verification

| Check | Result |
|---|---|
| Focused availability screen, voice and surge tests | 3 files / 25 tests passed |
| Full frontend/offline regression suite | 214 files / 2,022 tests passed; exit 0 |
| Final TypeScript check | Passed |
| Latest platform check | `build OK` |
| Production build and Android synchronization | Passed, including permission-bundle verification |
| Synchronized production web files | 109/109 byte-identical |
| Browser UI, development and production-built app | English, Hindi and Telugu at 320×800 and 360×800 passed on both |
| Production-built desktop UI | English, Hindi and Telugu at 1280×1800 passed |
| Information popup | Opens only when tapped, translated contents visible, closes with Escape |
| Slot presentation | Same-row tags where they fit, coloured backgrounds, zero hidden, large amounts readable |
| Availability controls | Unsaved day edits retained; Full Day, Remove All, Same for Every Day and single seven-row save passed |
| Independent code review | One voice-applicability finding corrected; focused and full tests passed afterward |
| Native Android tests | 21 suites / 160 tests; zero failures, errors or skips |
| Final debug APK | Compilation passed; v2 signature verified; app 10.0.10 (110), target SDK 36 |
| Packaged production web files | 108/108 byte-identical; only `sounds/.gitkeep` intentionally not packaged |
| Physical Android / real Worker and Admin sessions | Not available; not marked passed |

Browser screenshots use synthetic workers, community pricing and intercepted saves. They are UI evidence, not proof of real account authorization or production saves. Production pricing metadata was not reinstalled or changed in this task.

## Files

The screenshots archive contains twelve actual browser captures: screen and popup in all three languages, at both widths. Amounts and worker state are synthetic test fixtures; the large amount deliberately tests layout rather than representing a real offer.

Final APK: `Didi-Now-Partner-Availability-Polish-Test-10.0.10-110.apk`, 56,658,997 bytes. SHA-256: `240443936f2d4a54a1dd65ea6141579150d0e6abd524ec3e6bf6dd3c7cc2bb8a`.

Final production-built captures: `Availability-Polish-Screenshots-Production.zip`. The earlier screenshots archive contains the development-server captures; both passed the same checks.

Android compilation used a temporary isolated workspace. Two setup attempts lacked the generated dependency path and verification-script inputs; those environmental inputs were supplied without changing project configuration. The final native compilation passed in 1m43s.

## Physical Android verification

1. Use an owner-approved spare test phone and authorized test worker account. Do not install over an active worker's only working phone.
2. Install the final debug test APK. If its signature conflicts with the installed app, stop; do not uninstall the production app or erase its data. Use a separate device or an owner-signed package.
3. Confirm the compact line, information icon, translated popup and green/orange tags in English, Hindi and Telugu. Check Maid-only, Bathroom-only and dual-qualified workers with existing pricing settings.
4. Tap and stop the voice guide; confirm applicable-service wording and installed-language voices. Verify popup closing and scrolling on a small screen.
5. Toggle slots, switch days, exercise Full Day/Remove All/Same for Every Day, save and reopen. Compare the same shared hours in authorized Admin.
6. Check background/resume and offline/reconnect. Record device model, Android version, app version, installation result and screenshots without private account, customer, bank or OTP information.

## Readiness

**GO for the controlled frontend/test APK package:** focused/full regressions, multilingual UI, production build, synchronization, native tests, signature and packaged-file checks passed. **NO-GO for production release certification:** physical Android and authorized Worker/Admin-session verification remain release gates. Publication and mandatory updates remain unapproved. The separate security audit and remediation are outside this task.