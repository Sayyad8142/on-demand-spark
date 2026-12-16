# Remaining security errors — compatible source preparation

Verified 16 December 2026 from live read-only metadata and current Worker/User/Admin source snapshots. **No part of `007`, `007B`, `008` or `008B` is deployed.** The new User App Edge Function and reader files are handoffs only. No pricing, booking, dispatch, wallet, payment, payout, OTP, availability, attendance, step-counter or bank-scanning behavior is changed.

## Release-blocking coordination finding

The latest Admin snapshot `acbf7257` contains a separate staged `docs/focused-security-fixes-20261216` package. Its `001` leaves `flat_size` publicly readable on every active-community flat; its `002` moves only two operational fields and leaves Worker release/payment internals in the public row. It therefore does not meet the full minimization requirement. Its `admin_flats` and `admin_private.app_operational_config` contracts also conflict with this package.

**Do not deploy or combine the two designs.** `007B` and `008B` deliberately refuse to run if that Admin package is detected. A minimal Admin source handoff is in `admin-compatibility/`; the standalone task is `admin-coordination-prompt.md`.

## Error 1 — Anyone can read every record in `flats`

| Item | Verified finding |
| --- | --- |
| Scanner ID | `lov_db_rls_tautology_permissive_v1_15fcd7d2e0db7263` |
| Root cause | `Public read flats` and `public_read_flats` both grant unrestricted SELECT to PUBLIC; anonymous SELECT is granted on the base table. |
| Production metrics | 6,768 rows, 4,068 non-null sizes, 5 communities and 32 buildings. |
| Exploitability | Confirmed anonymous read. No resident name, phone, account or booking column exists in this table. |
| Impact | Bulk property-unit/layout/size enumeration and reconnaissance; no demonstrated account takeover or booking modification. |

### Every exposed flat field

| Field | Current anonymous exposure | Required audience after correction |
| --- | --- | --- |
| `id` | Yes | Public selection RPC only; needed to save the managed flat ID. |
| `building_id` | Yes | Public selection RPC only; needed for tower scoping. |
| `community_id` | Yes | Public selection RPC only; needed for community scoping/stale-choice checks. |
| `flat_no` | Yes | Public selection RPC only; needed for picker and address. |
| `display_name` | Yes | Public selection RPC only; villa/PHF label. |
| `flat_size` | Yes, for 4,068 rows | Only the verified owner through `get-my-flat-size`; Admin/internal services for management/pricing. Never public catalogue data. |
| `tower` | Yes | Admin/internal only; not needed by the current picker, which derives display labels. |
| `floor` | Yes | Admin/internal only. |
| `door` | Yes | Admin/internal only. |
| `created_at` | Yes | Admin/internal only. |
| `updated_at` | Yes | Admin/internal only. |

### Dependencies verified

- **User App `a02a0a6f`:** `useFlats` reads the five picker fields for registration and Profile editing; `useFlatSize` reads arbitrary `flats.flat_size` by profile flat ID for Profile and shared Maid booking screens. `_shared/maidPricing.ts` reads flat size using a service client. Community/building selection uses separate tables. Bathroom pricing does not need a new flat-size read.
- **Worker current source:** no runtime `flats` reader. No Worker source or AAB change is required for this design.
- **Admin `acbf7257`:** full inventory, create/edit/delete/import, villas/PHF, counts, building deletion, Manual Booking and Customer Detail size editing. The supplied Admin handoff keeps those operations on the authenticated Admin base-table policy and removes its conflicting view dependency.
- **Database/internal:** live `enforce_booking_flat_size_and_price` is SECURITY DEFINER and service-only. All live functions referencing `app_config` are SECURITY DEFINER; the flat pricing trigger continues reading base data independently of customer grants.

### Exact correction

**Stage A — `007_flats_public_catalogue_PROPOSED.sql`:** adds only `get_community_flats(community,building)`. It returns the five picker fields, restricts rows to active communities, preserves `building_id IS NULL` semantics, and changes no existing policy/grant.

**User App transition:** deploy the new Firebase-verified `get-my-flat-size` function and migrate four readers from the supplied handoff. The original `get_my_flat_size()` SQL design was removed because the User App has no Supabase Auth session; `auth.uid()` cannot identify its Firebase customer.

**Stage B — `007B_flats_base_table_restrictions_PROPOSED.sql`:** removes both public policies, scopes Admin management to authenticated Admins, and revokes anonymous SELECT. Ordinary authenticated roles retain their existing grants but have no base-table policy; Admin and service access remain. Public selection continues through Stage A; own size continues through the verified Edge Function.

## Error 2 — Anyone can see the phone numbers in `app_config`

| Item | Verified finding |
| --- | --- |
| Scanner ID | `lov_db_rls_tautology_permissive_v1_2d9f3a1bfab6468a` |
| Root cause | `Public can read app_config` grants PUBLIC whole-row SELECT; `app_config_authenticated_read` independently grants every signed-in user the same row. |
| Production metrics | One singleton row, 33 columns. |
| Exploitability | Confirmed anonymous whole-row read. No anonymous write policy was found. |
| Impact | Operational/dispatch/payment/Worker-release reconnaissance. The customer support phone itself is intentionally public; the scanner title is only partly applicable. |

### All 33 configuration keys

| Key | Public allowlist | Reason / current dependency |
| --- | --- | --- |
| `id` | No | Internal row identity; Admin only. |
| `created_at` | No | Internal ordering metadata; the RPC uses it without exposing it. |
| `updated_at` | **Yes** | Customer legacy update metadata/diagnostics; no operational secret. |
| `support_phone` | **Yes** | Intentional public customer support contact. |
| `min_user_version_code` | **Yes** | Legacy customer update compatibility. |
| `min_user_version_name` | **Yes** | Legacy customer update compatibility. |
| `latest_version_name` | **Yes** | Legacy customer update compatibility. |
| `user_update_message` | **Yes** | Customer update text. |
| `play_store_url_user` | **Yes** | Customer Android store link. |
| `force_update` | **Yes** | Legacy customer update flag; current native updates use `get_app_update_decision`. |
| `update_title` | **Yes** | Customer update text. |
| `soft_update_message` | **Yes** | Customer update text. |
| `soft_update_enabled` | **Yes** | Legacy customer update flag. |
| `ios_store_url` | **Yes** | Customer iOS store link. |
| `release_notes` | **Yes** | Customer release text. |
| `enable_pay_after_service` | **Yes** | Current User App payment-method visibility; server enforcement remains service-side. |
| `bookings_paused` | **Yes** | Current customer all-booking pause display/fresh admission check; DB trigger remains authoritative. |
| `bookings_paused_message` | **Yes** | Customer pause message. |
| `scheduled_bookings_paused` | **Yes** | Current scheduled-booking pause display/fresh admission check. |
| `min_worker_version_code` | No | Worker release operations. |
| `play_store_url_worker` | No | Worker release operations. |
| `ios_store_url_worker` | No | Worker release operations. |
| `latest_worker_version_name` | No | Worker release operations. |
| `min_worker_version_name` | No | Worker release operations and Admin/health checks. |
| `worker_hard_update_enabled` | No | Worker release operations. |
| `worker_soft_update_enabled` | No | Worker release operations. |
| `worker_update_title` | No | Worker release operations. |
| `worker_update_message` | No | Worker release operations. |
| `worker_release_notes` | No | Worker release operations. |
| `worker_support_phone` | No | Worker-only support channel; not customer support. |
| `disable_online_payments` | No | Payment operations; current Admin setting and server configuration, not a public key. |
| `bypass_worker_freshness_gate` | No | Dispatch operations; explicit private-field target. |
| `enable_bank_payout_details` | No | Worker/payment feature operations; no payout value or processing change. |

The 17-field RPC contains only the rows marked **Yes**. The canonical row is the oldest `created_at` singleton, matching booking-pause enforcement. Production has a singleton index, so this does not change a multi-row value choice. Current maintenance uses `ops_settings`; current mandatory updates use `app_update_configs` through `get_app_update_decision`; current support contact details are local source. Those systems are not migrated or changed.

### Exact correction

**Stage A — `008_app_config_public_projection_PROPOSED.sql`:** adds `get_public_app_config()` returning only the 17 approved keys and changes no table access.

**User App transition:** `useAppConfigFlags` uses direct/proxied RPC only, preserving default-hidden and cache behavior. `useBookingPauseFlags` uses the RPC, preserving strict booleans, custom messages and fail-open network behavior. No server booking/payment reader changes are needed.

**Stage B — `008B_app_config_base_table_restrictions_PROPOSED.sql`:** removes both broad read policies, adds authenticated Admin read, scopes Admin update to authenticated Admins, and revokes anonymous SELECT. Existing Admin insert and internal service permissions remain; no configuration value changes.

## Backward compatibility and required application updates

- Stage A is backward compatible: all old table reads remain while new readers are deployed.
- Current User App source requires four reader changes and the new own-size function. Publish web and release new Android/iOS native versions before Stage B. Current candidate metadata is Android `10.8`/build `18`; iOS target metadata says `18.11`/build `9`, but the iOS snapshot is partial. No version bump or store upload is performed here.
- Current Worker source needs no change/AAB. Current Admin needs the two supplied reader files instead of its conflicting staged privacy source.
- Historical `.git` source and old store binaries were unavailable. Therefore compatibility with versions older than the inspected snapshots cannot be certified. Oldest-supported physical User and Worker app smoke tests are mandatory before Stage B; if an old Worker build directly reads private `app_config` fields, it also needs an update or must remain supported during a longer hold.

## Targeted rollback

- Stage B rollbacks restore only the captured legacy public policies and anonymous SELECT. They reopen the old exposure and require approval unless needed to stop an active regression.
- Stage A rollbacks drop only the new public RPCs, after Stage B is rolled back or was never applied. The User App own-size function can be removed separately after restoring a compatible reader; no database content is deleted.
- No rollback touches bookings, prices, wallets, payments, payouts, OTP, availability or configuration values.
