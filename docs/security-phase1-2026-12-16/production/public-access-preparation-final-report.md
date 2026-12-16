# Public-access security preparation — final source-only report

Date: 16 December 2026. Starting revision: `7e393eeb`. Scope: the two remaining anonymous-read errors, compatibility preparation, isolated regression testing and remaining-finding classification.

**No production migration, Edge deployment, application publication, configuration write, real booking, payment or payout occurred.** Live queries were SELECT-only. QR storage and all booking, dispatch, pricing, wallet, Razorpay, Cashfree, NEFT, earnings, OTP, attendance, availability, step-counter and bank-scanning behavior remain unchanged.

## New findings that changed the original proposal

1. **The original own-flat-size RPC was incompatible with the User App.** The current customer app uses Firebase identity and an anonymous Supabase browser client, so `auth.uid()` cannot authorize that read. The SQL RPC was removed. The replacement `get-my-flat-size` Edge Function verifies Firebase identity before constructing a service-role client and accepts no customer/flat ID.
2. **The latest Admin snapshot has a conflicting partial privacy package.** Its flat policy still exposes every active flat's `flat_size`; its config change leaves other operational fields public and creates conflicting view/private-schema dependencies. The new Stage B migrations refuse to stack on it. A two-file Admin compatibility handoff and standalone prompt are supplied.
3. **Historical native compatibility cannot be certified from source snapshots.** Neither User nor Admin snapshot contains `.git` history or old store binaries. Stage A preserves current installed apps, but Stage B requires oldest-supported physical app checks before approval.

Live preflight confirms `admin_flats`, `admin_private.app_operational_config`, `get_community_flats`, `get_public_app_config` and the obsolete `get_my_flat_size` are all absent.

## Exact security corrections

| Finding | Stage A — no existing access removed | Compatibility release | Stage B — separate approval required |
| --- | --- | --- | --- |
| `flats` anonymous whole-row read | `007`: five-field active-community `get_community_flats`; supports apartments and PHF/villa null-building selection | Deploy Firebase-verified own-size function; migrate `useFlats`/`useFlatSize`; use supplied Admin base-table reader | `007B`: drop both public reads, authenticated Admin management, revoke anonymous SELECT; public picker and own-size endpoints remain |
| `app_config` anonymous whole-row read | `008`: 17-key `get_public_app_config`; canonical oldest singleton | Migrate Pay After Service and booking-pause hooks to direct/proxied RPC; preserve fail-open/default-hidden behavior | `008B`: drop both broad reads, authenticated Admin read/update, revoke anonymous SELECT; values and service access unchanged |

`009_public_access_verification_PROPOSED.sql` performs 15 read-only post-Stage-B checks. Each migration has a targeted rollback. Stage A rollbacks remove only new RPCs; Stage B rollbacks restore only captured legacy policies/grants. Conflict guards stop if the separate Admin package or changed schemas are detected.

Every flat field and all 33 configuration keys are individually classified in `two-error-proposals.md`. Public flat selection excludes `flat_size`, tower/floor/door and timestamps. Public configuration excludes all Worker release, dispatch, payout-feature and online-payment operational fields. The intentional customer support phone remains public.

## Compatibility results

| Area | Source/fixture result | Verification boundary |
| --- | --- | --- |
| Startup/loading | Disposable User App production build passed; startup update/maintenance dependencies remain on their existing separate tables/RPCs | No physical native launch yet |
| Registration/login | Managed flat RPC preserves signup/Profile selection and failure behavior; existing login does not gain a new flat-table prerequisite | No real OTP or account created |
| Community/tower/flat | Apartment and PHF/villa scoping, cache separation, missing prerequisites, cancellation and denied reads passed | Oldest native versions still required |
| Own flat size/privacy | Verified Firebase UID only; customer/flat IDs are never accepted; stale size is cleared on account/flat changes and failures | Customer-A/customer-B staging sessions still required |
| Instant/scheduled, Maid/Bathroom | Existing isolated quote, trigger, checkout and admission suites passed without formula changes | No live booking created |
| Wallet/Razorpay/mixed | Existing simulated payment suites passed for committed quotes, replay, insufficient balance and rollback | All transaction IDs and rows are fixtures; no real charge/debit |
| Pause/maintenance/updates | Pause flags retain strict booleans/messages/fail-open transport; maintenance and native update suites passed | Current native update contract remains `get_app_update_decision` |
| Worker registration/availability | Current Worker has no runtime `flats` or `app_config` table reader and needs no source change/AAB | Oldest Worker binaries were unavailable; smoke test before Stage B |
| Admin | Admin full access and writes passed PGlite fixtures; two supplied source contracts passed | Apply/test the handoff in the actual Admin project before coordinated release |
| Anonymous/customer/Worker/Admin/service | Seven synthetic PGlite tests cover allowed/denied access, both Admin levels, service access, conflicts and rollbacks | No production role/session was created or modified |

## Regression results

| Check | Result |
| --- | --- |
| New PGlite Stage A/Stage B/policy/rollback/conflict/verification tests | **7 passed, 0 failed** |
| User reader, ownership, registration and profile-link tests | **40 passed, 0 failed** |
| Firebase Edge handler tests + `deno check` | **5 passed, 0 failed; type-check passed** |
| Admin handoff source contracts + empty-singleton patch dry-run | **2 passed, 0 failed; patch applies cleanly** |
| Broader User App isolated regressions | **484 passed, 0 failed across 23 suites** |
| Disposable User App production build | **Passed** |
| Full Worker sequential regression | **164 files / 1,622 tests passed; 0 failed or timed out** |
| Fresh production scan | **47 findings: 2 errors, 32 warnings, 13 info**; unchanged because nothing deployed |

The broader run includes operating hours, Maid/Bathroom pricing, instant/scheduled checkout, wallet-only/Razorpay/mixed fixtures, replay and rollback, maintenance/update paths and native release contracts. The excluded UI test was not excluded here: `maid-quote-refresh` passed all nine tests. Build warnings are existing dependency/chunking notices, not test failures.

## Required application updates

- **User App:** source changes and the new read-only Edge Function are required. Publish web and release new Android/iOS apps before Stage B. Current source metadata records Android `10.8`/build `18` and iOS target `18.11`/build `9`; no version bump/signing/upload was performed.
- **Worker App:** no source change or new AAB for the inspected current source. Historical builds still require the physical compatibility gate.
- **Admin Panel:** apply and test the two supplied compatibility readers in the separate project; do not deploy its conflicting partial `001`/`002` package with this design. A coordinated web publication is required only after the Admin project's own verification.

## Approval-gated deployment sequence

1. Choose this coordinated design and have the separate Admin project apply/test the two-file handoff. Do not deploy its conflicting flat/config package or unrelated wallet work.
2. Capture fresh live policies, grants, schema and rollback evidence; re-run the conflict preflight.
3. Separately approve and apply Stage A `007` and `008` independently. Verify old direct table readers still work and the new RPCs return only allowed fields.
4. Separately approve and deploy only User App `get-my-flat-size`. Verify anonymous denial and synthetic customer-A/customer-B ownership in staging.
5. Apply the User App reader handoff, regenerate types after Stage A, run its full regression/build, then publish web and release Android/iOS through the owner's normal store process.
6. Verify the oldest supported physical User and Worker apps plus an authenticated Admin: startup, registration/login, selection, own size, Maid/Bathroom instant/scheduled admission, simulated wallet/Razorpay/mixed checkout, pause/maintenance/update behavior and Admin CRUD/settings. Do not use real payments.
7. After the owner sets the supported-version cutoff, separately approve Stage B. Apply `007B` and verify immediately; independently apply `008B` and verify immediately. Run `009` and a fresh scan.
8. On regression, execute only the affected Stage B rollback and report it. Do not restore the whole database or delete any content.

## Remaining warnings, informational findings and lint

The consolidated tracker classifies every original/new finding and does not treat scanner omission as resolution.

- **32 warnings:** 3 confirmed configuration/metadata exposures, 21 theoretical mutable-search-path hardening items, 1 guarded dynamic-SQL item without demonstrated injection, 2 audience decisions and 5 intentional public behaviors.
- **13 informational:** 2 confirmed exposures (`dispatch_config` and legacy QR), 3 audience decisions, 4 duplicate rows, 3 intentional public content/artifact groups and 1 conditional password-hardening item.
- **False-positive/duplicate precision:** intentional public submissions/content are no longer mislabeled as vulnerabilities; duplicates remain open with their underlying issue rather than counting as resolved.
- **255 security lint results:** 231 warnings + 24 info across nine types. They include 24 usually default-deny no-policy tables, 56 mutable search paths, 2 public-schema extensions, 1 API materialized view, 20 anonymous and 149 signed-in definer-execution grants, email OTP expiry, leaked-password protection and Postgres patches. These need targeted review, not automatic cleanup.
- **622 separate performance advisories:** 36 unindexed foreign keys, 161 Auth RLS initialization-plan items, 407 multiple-policy items and 18 duplicate indexes. They are not additional security vulnerabilities.

No historical migration or unrelated finding was modified, ignored or marked fixed. Legacy QR storage remains unchanged. Phase 2 pricing/wallet work has not started.
