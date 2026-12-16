# Standalone Admin Panel coordination prompt

Work in the separate **Didi Now Dashboard** project. Do not execute migrations, deploy Edge Functions, publish the Panel, initiate bookings/payments/payouts, or change pricing/wallet/OTP/dispatch behavior.

The Worker project's full `007/008` public-access proposal is the selected design for this coordination handoff. Your current snapshot `acbf7257` contains a different staged `docs/focused-security-fixes-20261216` package. Do **not** deploy or combine that package's `001_flats_access.sql` or `002_app_config_privacy.sql` with this design: it leaves every flat's size and several operational `app_config` fields publicly readable and introduces conflicting view/private-schema contracts. Its unrelated quiz/wallet work is outside this request.

## Required source-only correction

1. Copy `admin-compatibility/src/lib/adminFlats.ts` from the Worker handoff over the same path. This keeps the existing helper name but reads `flats`; full rows remain available only through the authenticated Admin policy after `007B`.
2. Copy `admin-compatibility/src/lib/operationalConfig.ts` over the same path. It reads and updates only `bypass_worker_freshness_gate`, `enable_bank_payout_details` and `updated_at` on the singleton `app_config` row through the authenticated Admin policies. It does not call the conflicting private-config RPCs. Apply `Settings.empty-singleton.patch` so the operational read occurs only after an existing or newly inserted singleton exists; otherwise an empty table cannot be initialized.
3. Keep every existing Admin flat write on `flats`. Verify list/create/edit/delete/bulk import, villas, PHF fields, community/building counts, building-deletion guard, Manual Booking and Customer Detail size editing.
4. Keep Settings insert/update behavior and existing audit triggers unchanged. Verify existing/empty singleton loading, Pay After Service, online-payment setting, all/scheduled booking pauses, Worker version display, operational toggles and audit evidence. Do not alter any value during isolated tests.
5. Add the supplied `admin-reader-contract.test.ts` and update any tests that require `admin_flats` or private operational RPCs. Test anonymous, customer, Worker, ordinary Admin, privileged Admin and service roles with synthetic rows.
6. Run the focused Admin flat/config suites, full relevant Admin regression suite, typecheck and build. Report actual results and any old-installed-version checks that still require the owner.

## Coordinated hold

Do not publish the Admin source before its tests pass. Production `007B/008B` still requires the separate User App function-first release, native oldest-supported-app checks and owner approval. If the owner instead selects the Admin project's partial privacy design, stop this handoff and request a new coordinated review; do not mix the two designs.
