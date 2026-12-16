# Remaining security errors — investigation and undeployed proposals

Verified 16 December 2026 after the approved lesson-target and payout-template corrections. Neither proposal in `007` or `008` has been deployed. No pricing, booking, dispatch, wallet, payment, payout, OTP, availability, attendance, step-counter or bank-scanning behavior is changed by these files.

## Error 1 — Anyone can read every record in `flats`

| Item | Verified finding |
| --- | --- |
| Exact finding | **Anyone can read every record in flats** |
| Scanner ID | `lov_db_rls_tautology_permissive_v1_15fcd7d2e0db7263` |
| Affected object | `public.flats` |
| Root cause | Two overlapping policies, `Public read flats` and `public_read_flats`, both grant unrestricted SELECT to PUBLIC. The table also has anonymous SELECT privileges. |
| Production metrics | **6,768 flat rows**, including **4,068 flat-size values**, across **5 communities** and **32 buildings**. |
| Exploitability | **Confirmed anonymously readable in production.** No authentication is required by either SELECT policy. |
| Data classification | Unit IDs, building/community associations, flat numbers, display names, tower/floor/door values, flat sizes and timestamps. No resident name, phone number or other direct resident PII was found in this table. |
| Business/security impact | Bulk property-unit and layout enumeration, disclosure of unit-size metadata and easier reconnaissance/social engineering. This is not evidence of resident-account takeover or booking modification. |

### Required public and private fields

Current User App onboarding and flat selection require only `id`, `building_id`, `community_id`, `flat_no` and `display_name`. `useFlats` already selects exactly those five fields. Current User App pricing reads `flat_size` separately for the flat linked to the signed-in customer's profile; it does not need every other unit's size. Admin requires the complete row for address management. Internal booking/pricing services require controlled server-side access to `flat_size`.

`tower`, `floor`, `door`, timestamps and all units' `flat_size` values do not need anonymous base-table exposure. Community selection itself uses `communities`, not `flats`.

### Proposed correction — staged `007`, not deployed

1. `get_community_flats(community_id,building_id)` returns only the five selection fields for the requested community/building.
2. `get_my_flat_size()` derives the customer from `auth.uid()`, joins that customer's `profiles.flat_id`, and returns only their own size.
3. Remove both PUBLIC flat-read policies, scope Administrator management to authenticated Admins, and revoke anonymous base-table privileges. Keep authenticated Administrator management and service-role access.

### Compatibility and rollout

The current User App reads `flats` directly in `useFlats` and `useFlatSize`; the Admin Panel also manages flats directly. Therefore **do not deploy the restrictions before the User App readers move to the RPCs**. First deploy only compatible server functions, publish the User App change through the owner's normal release process, verify onboarding/profile/pricing, then restrict the base table after the supported-version decision. Admin requires no contract change because its Admin policy remains. Worker has no flat-table reader.

**Application update:** User App source update required; a new User App AAB is required if its distributed native app contains these readers. **No Worker AAB required.** Admin web requires no change for this proposal.

## Error 2 — Anyone can see the phone numbers in `app_config`

| Item | Verified finding |
| --- | --- |
| Exact finding | **Anyone can see the phone numbers in app_config** |
| Scanner ID | `lov_db_rls_tautology_permissive_v1_2d9f3a1bfab6468a` |
| Affected object | `public.app_config` |
| Root cause | `Public can read app_config` grants PUBLIC SELECT of every column; `app_config_authenticated_read` independently grants every signed-in user the same whole-row access. |
| Production metrics | One singleton configuration row with **33 columns**. |
| Exploitability | **Confirmed anonymously readable in production.** The exposure is read-only; no anonymous Administrator write path was found. |
| Data classification | Customer support phone and customer release/booking-display fields are intentionally public. Operational and Worker-only fields are unnecessarily included. |
| Business/security impact | Disclosure of dispatch/payment/feature-switch internals and Worker release operations can aid reconnaissance and social engineering. The finding does not itself let a caller change booking, payment or payout behavior. The scanner's phone-number wording is only partly applicable because the customer support phone is meant to be public. |

### Public versus private fields

Current User App evidence requires these customer-facing fields:

- `enable_pay_after_service`.
- `bookings_paused`, `bookings_paused_message`, `scheduled_bookings_paused`.
- Customer update/support metadata where supported historical versions need it: `support_phone`, `min_user_version_code`, `min_user_version_name`, `latest_version_name`, `user_update_message`, `play_store_url_user`, `force_update`, `update_title`, `soft_update_message`, `soft_update_enabled`, `ios_store_url`, `release_notes`, `updated_at`.

Keep operational fields private to Administrator/internal services, especially `bypass_worker_freshness_gate`, `enable_bank_payout_details`, `disable_online_payments`, all Worker update/version/store fields, `worker_support_phone`, `min_worker_version_code`, `latest_worker_version_name`, internal IDs and timestamps not required by the client. Worker currently uses the public Admin `get_app_update_decision` contract and has no runtime `app_config` table reader.

### Proposed correction — staged `008`, not deployed

1. `get_public_app_config()` returns only the explicit customer-facing allowlist above.
2. Remove both broad read policies and anonymous base-table privileges.
3. Add an authenticated Administrator read policy and scope the existing Administrator update policy to authenticated Admins. Preserve Administrator insert and all service-role permissions. Do not change any configuration value.

### Compatibility and rollout

Current User App `useAppConfigFlags` uses `select=*`; `useBookingPauseFlags` directly reads three pause fields. Admin Settings reads and writes the complete row as an Administrator. Therefore **do not deploy base-table restrictions before the User App readers move to the allowlisted RPC**. Release and verify the User App first, then restrict the table after the supported-version decision. Admin's whole-row access remains through its Admin policy; internal functions retain service-role access.

**Application update:** User App source update required; a new User App AAB is required if its distributed native app contains these readers. **No Worker AAB required.** Admin web requires no change for this proposal.

## Approval boundary

Both SQL proposals and targeted rollbacks are source-only. They require isolated fixture verification, User App source changes, staged compatibility testing and separate production approval. No production policy from either proposal was executed in this task.
