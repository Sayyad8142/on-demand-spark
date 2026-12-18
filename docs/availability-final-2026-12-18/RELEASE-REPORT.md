# Final Availability verification and release readiness — 18 December 2026

## Decision

- **GO for the controlled code/test package:** compact surge tags, production metadata consumption, backward-compatible parsing, translations, full regressions, production build, Android sync, native unit tests and APK asset verification passed.
- **NO-GO for declaring full production release readiness:** no authorized Worker/Admin session or physical Android device is available here. Those checks are explicitly pending, not passed.
- The previously approved pricing metadata remains installed. This verification turn executed **no production SQL migration or pricing change**, published nothing and activated no update.

## Final compact UI

Each adjusted time range now has compact tags beneath it, for example `Maid +₹10`, `Bathroom +₹10`, `Maid −₹5` and `Bathroom −₹10`.

- Positive: green with an up arrow.
- Negative: orange with a down arrow.
- Both services share one horizontal flex row where they fit and wrap when needed.
- Zero/inactive adjustments and unqualified services are absent.
- Long estimated-earnings sentences no longer appear inside individual slots; the compact explanatory/applicability note remains above the slots.
- The Select Service section remains removed.
- Time range, toggle alignment, shared availability controls and Save placement are preserved.

### Actual final production-build screenshots

Screenshots use the real final implementation with synthetic intercepted worker/community/pricing data; they are not represented as live customer or worker records.

- English: `Availability-Final-English-360.png`, `Availability-Final-English-320.png`.
- Hindi: `Availability-Final-Hindi-360.png`, `Availability-Final-Hindi-320.png`.
- Telugu: `Availability-Final-Telugu-360.png`, `Availability-Final-Telugu-320.png`.
- Earlier before-state: `Availability-Before-Synthetic-320.png`.

At both widths, all three languages passed checks for side-by-side tags where possible, green/orange treatment, hidden zero values, no horizontal page overflow and no toggle overlap. A synthetic `Maid +₹10,00,000` value remained readable without covering the toggle.

## Production integration and compatibility

Read-only production checks confirmed:

- Installed private pricing reader MD5: `8fd571895f069997c30482a904525eb5`.
- Public `get_my_service_pricing()` wrapper MD5 remains `a9cea8371b4f4c8fdca3c65aacd54d34`.
- The new `slot_adjustments_by_service` metadata is present: Maid `instant_and_scheduled`; Bathroom Cleaning `scheduled`.
- Anonymous wrapper execution remains denied; authenticated execution remains allowed.
- `worker_availability` retains the shared worker/day model and its original columns; no service-specific availability merge or migration occurred.
- Booking-pricing trigger MD5 remains `ef4a0fc0a61ab4ec54e557a563690a2e`.
- Payout-core MD5 remains `c48fceffca89d3195687c4ab7e5fdfa8`.

The production-built consumer was tested against replies matching that contract. Maid-only, Bathroom-only and dual-qualified fixtures showed only eligible services and correct applicability. Two synthetic communities returned distinct amounts without cross-community tags. A legacy reply without the new metadata stayed usable and conservatively retained scheduled-only wording, protecting existing installed-client compatibility.

No authorized production Worker/Admin session could be minted for this user-managed backend. Therefore real-session community privacy, Admin smoke behavior and production-visible amounts remain manual gates.

## Availability controls and recovery verification

The production-build Playwright harness verified:

- Day switching does not reset unsaved slot edits.
- Individual toggles, Full Day, Remove All and Same for Every Day work.
- Same for Every Day saves seven shared weekday rows, including normalized `07:00:00`, and reopening restores them.
- Community switching uses that community's amounts without duplicate pricing fetches.
- Offline request failure hides stale surge hints; reconnect refreshes and restores them.
- Browser visibility/resume preserves the screen and pricing state.
- English, Hindi and Telugu switching and saved-language cold-load restoration render correctly in the production build.
- Tap-only voice guidance and stop passed with a mocked browser speech engine.

Offline, visibility and speech results are controlled browser simulations. Physical Android radio recovery, OS background/resume, installed device voices and native cold start remain pending.

## Regression, build and independent review

| Check | Result |
|---|---|
| Full frontend/offline database suite | **214 files, 2,021 tests passed**, exit 0 |
| Production Vite build | Passed |
| Latest platform type/build entry | `build OK` |
| Capacitor Android sync | Passed |
| Android permission/bundle verification | Passed |
| Source `dist` versus synced Android assets | **109/109 files present and byte-identical** |
| Native Android unit tests | **21 suites, 160 tests; 0 failures/errors/skips** |
| Native debug APK compilation | Passed, `BUILD SUCCESSFUL` in 2m14s |
| Real web assets packaged in APK | **108/108 byte-identical**; only `sounds/.gitkeep` intentionally absent |
| Independent code review | Clean: 0 critical/high/medium/low findings |
| Attached physical devices | None; `adb devices` returned an empty list |

The final direct Android build used Java 21, Android SDK 36, Gradle 8.11.1 and AGP 8.9.2. An initial temporary-copy build lacked Capacitor dependencies; the successful final check ran directly against the project with the isolated SDK. Local Gradle/build artifacts and the temporary SDK setting were removed from the source change. Regenerated icon byte churn was reverted after confirming identical pixels; artwork did not change.

## Test APK and manual gates

- File: `Didi-Now-Partner-Availability-Final-Test-10.0.10-110.apk`.
- Version: **10.0.10 (versionCode 110)**.
- Size: **56,658,037 bytes**.
- SHA-256: `1ad6d1faf0efdcd8d5c23eca3fbff737b8e89b73d9b250f54ea3f7c1a10969f4`.
- Type: debug test build, not a published or mandatory-update release.

`ANDROID-MANUAL-TEST.md` gives exact installation, qualification, community, language, voice, save/reopen, offline/reconnect, background/resume and Admin checks. If a signature conflict occurs, the instructions require stopping rather than uninstalling the production app or erasing worker data.

## Files changed

Source and tests:

- `src/pages/Availability.tsx` — compact horizontal/wrapping tags; existing calculation, qualification and save logic retained.
- `src/i18n/locales/en.json`, `hi.json`, `te.json` — short signed amounts and service labels.
- `src/i18n/config.ts` — reapply a saved lazy language after loading so subscribed screens rerender.
- `src/i18n/__tests__/lazyLanguage.test.ts` — rendering regression for saved-language restoration.
- `src/lib/__tests__/availabilityScreen.test.tsx` — compact tags, wording removal and same-row layout assertions.
- Synced Android web assets under `android/app/src/main/assets/public/` — regenerated from the final production build.

Verification documents:

- `docs/availability-final-2026-12-18/BROWSER-VERIFICATION.md`.
- `docs/availability-final-2026-12-18/ANDROID-MANUAL-TEST.md`.
- `docs/availability-final-2026-12-18/RELEASE-REPORT.md`.
- `docs/security-audit-2026-12-18/` — separate read-only audit and raw advisor/scanner evidence.
- `roadmap.md` — completed checks and external release gates.

## Unchanged safety boundaries

No source or production change was made to booking pricing amounts/calculations, customer charges, worker commission/earnings, qualifications, saved-hour schema, booking eligibility, dispatch/allocation, Admin permissions, wallet/payment/payout processing, OTP, completion logic or update activation. No production bookings or financial transactions were created.

## Separate security audit

The separate report categorizes **190 database advisories** and **22 current scanner findings** by severity, evidence-based exploitability, affected functionality and remediation. It distinguishes confirmed public policies from guarded/intentional surfaces and identifies manual authorization review needs. No security finding was automatically fixed. See `Security-Advisory-Audit-2026-12-18.md` and its raw evidence files.

## Remaining blockers

1. Install the supplied APK on a physical test Android device and return the manual evidence.
2. Run authorized Maid-only, Bathroom-only and dual-qualified Worker smoke checks in at least two existing communities.
3. Run the authorized Admin availability comparison.
4. Confirm native language voices, cold start, offline/reconnect and background/resume on the device.

Until those are complete, the controlled implementation is ready but full release certification remains **NO-GO**.
