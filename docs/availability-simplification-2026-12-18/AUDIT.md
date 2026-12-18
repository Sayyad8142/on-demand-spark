# Availability audit and simplification — 18 December 2026

## Result and scope

The service selector was removed, not hidden. It was implemented as a pricing-view switch: `surgeServiceKey` selected one service for `surgeBySlot`, never the schedule or eligible bookings. Workers now see applicable Maid and Bathroom Cleaning hints simultaneously, qualified by the worker's existing `service_types`. Community selection remains display-only and recoverable even when a selected community has no qualified hints. No migration is needed.

This is a frontend-only change. No production rows, functions, policies, permissions, pricing configuration, online status, booking assignment, OTP, payouts or official scoring were changed. No publication or update activation occurred.

## Audit evidence

Production was queried read-only. `worker_availability` has `id`, `worker_id`, `day_of_week`, `slots`, `updated_at`; **no service column**. It has UNIQUE(worker_id, day_of_week), a worker foreign key and weekday 0–6 constraint. Existing direct saves still upsert seven shared day records on that exact unique key. Separate service schedules are not represented in this table; none were merged or overwritten. The existing empty-array/day behavior is unchanged.

Worker qualifications are `workers.service_types`; production distinct values are Maid-only, Bathroom-only and both (in either array order). `get_dispatch_eligible_workers` and `get_eligible_workers` separately check `service_types`, community membership, shared weekday slots and existing connection/status requirements. Admin bulk enable separately checks Admin authentication, approval, service qualifications, community, restrictions and work conflicts. Removing the frontend switch cannot edit these checks.

Schedule RLS retains own-worker read/insert/update checks via verified `auth.uid()`, plus existing Admin read/all policies. No policy changed. The Admin application was not interactively exercised; compatibility here means the stored contract, policies and server readers are unchanged, not certification of every Admin screen.

## Frontend dependency map

- `src/pages/Availability.tsx`: worker lookup (`workers`: id/service_types, user_id→legacy id fallback), shared-hours read/upsert, day editor, Same for Every Day, Full Day, Remove All, fixed save, removed service-choice state/buttons, retained display-only community choice.
- `src/hooks/useServicePricing.ts`: one parameterless `get_my_service_pricing` read; existing authenticated-session check/renewal and foreground/online/native resume refresh unchanged. No extra request on changing service, community or day.
- `src/lib/servicePricingDraft.ts`, `servicePricing.ts`: strict returned catalogue, service keys, community identity, commission and slot applicability.
- `src/lib/availabilitySurge.ts`: existing after-commission estimate and 30-minute, 07:00–19:00 slot maps; arithmetic unchanged.
- `src/lib/availabilityVoice.ts`, `src/hooks/useAvailabilityGuide.ts`, `GuideSpeakerButton.tsx`: translated tap-only instructions; player behavior unchanged.
- `src/i18n/locales/{en,hi,te}.json`, `src/i18n/display.ts`: natural translated earnings labels and service names. Stored IDs remain unchanged.
- `BottomNav`, Button, worker Auth and toast hooks remain existing dependencies.
- `availabilityGate.ts`, `availabilityRequest.ts`, `workerDiagnostics.ts` remain unchanged schedule consumers; no new poller or fetch was introduced.

## Backend dependency map

- `get_my_service_pricing()` delegates to authenticated `worker_pricing_private.my_pricing_v1()` and returns only active communities belonging to the signed-in worker.
- Pricing reads existing `slot_surge_pricing` (community_id, service_key, slot_time, surge_amount, is_active), `communities.platform_fee_percent`, maid/bathroom/dish settings and existing loyalty tiers. The screen uses no new raw table reads.
- The deployed catalogue reports **scheduled bookings only**, but a later audit of the actual booking trigger confirms Maid supports instant and scheduled adjustments, whereas Bathroom uses scheduled adjustments. The catalogue applicability metadata is therefore outdated. The screen conservatively describes the supported scheduled-booking estimates, not an assertion that instant bookings never adjust. Estimates are not guaranteed earnings. Production active adjustment aggregates confirm positive and negative rows for both services, and zero Maid rows; therefore a Maid-only universal statement would be incorrect.
- `_create_worker_payout_core` floors commission on the **whole booking price** and reads server booking completion/payment state. A standalone adjustment estimate is not an exact per-booking entitlement at nonzero commission; all hints are labelled estimated. Actual earnings remain server-confirmed per booking. Customer-specific loyalty/tips are not added here.
- Existing `booking-notifications` reads shared worker_availability day/slots and separately filters worker service_types and community. `update-availability` changes online status via `set_worker_availability_manual`; it is unrelated to the removed selector and unchanged.
- Live schedule references discovered: update_worker_availability (overloads), get_dispatch_eligible_worker_count, get_worker_slot_supply, auto_create_worker_availability_slots, get_online_workers_count_core, admin_bulk_enable_worker_availability, get_scheduled_slot_availability, admin_audit_worker_eligibility, _worker_reset_one, handle_worker_response, try_enter_waiting_for_worker, admin_slot_supply_breakdown, get_dispatch_eligible_workers, admin_worker_availability_diagnosis, admin_private.worker_availability_diagnosis, worker_has_booking_slot, _log_slot_violation, vr_setup, recompute_availability_state, validate_scheduled_booking_slot, get_workers_for_slot, get_cancelled_booking_audit, admin_audit_inactive_worker, is_worker_available_at_time, seed_worker_availability, set_worker_availability, repair_scheduled_dispatch_windows, get_eligible_workers, trigger_seed_worker_availability, admin_private.wpa_rows and admin_private.performance_distribution. None modified.

## Visible changes

Before: permanent Select Service heading and two buttons; one selected service's adjustment badge beside a time and toggle; omitted services required switching.

After: bold time range; service-labelled estimated adjustments on the next line; green/up for positive, muted orange/down for negative; no labels for zero or missing adjustments. Hints can wrap while the toggle stays fixed and centered. Both qualified services remain visible without switching screens. Day actions can wrap at 320px. Save remains above native bottom navigation, respecting bottom safe area; header respects top safe area and dynamic viewport height.

The explanation says earn extra on selected slots, or explicitly mentions increases/reductions when negative values exist; scheduled/instant applicability and non-guaranteed after-commission estimates are translated. Voice help explains estimates without introducing automatic playback.

Two local inconsistencies were corrected: last slot now ends at 7 PM instead of 6 PM, and previously saved HH:MM starts are recognized as the same HH:MM:00 grid start. Generated/saved starts, Monday-first weekdays, range and interval are unchanged. Initial day still uses the phone's local weekday, as before; IST booking checks remain server-owned. Unifying local-day/IST initial selection is outside this UI change.

## Verification

- Focused controls: exact seven-day save payload, Full Day/Remove All, individual toggles, Same for Every Day and subsequent edits, no service selector, Maid-only/Bathroom-only/both hints, unsaved edits across days, HH:MM read compatibility and final-slot label, community picker recoverability and Telugu speech.
- Existing surge tests cover positive/negative/zero/missing, separate services, commission floor estimates, out-of-hours and unsupported applicability; no formula changes.
- Isolated **synthetic** browser rendering uses the actual Availability screen and shared controls, with no real service requests. Before/after at 1280×1800 and 320×800 (original English translations restored for accurate baseline screenshots); en/hi/te at 320px with positive/negative/large (₹10,00,000) amounts and no page/switch overflow; unsaved changes, mirrored days, save and reopening persisted synthetic hours passed. No production worker schedule was submitted.
- Independent review found a community-picker trap when first community had only unqualified hints. Corrected and protected by an additional test. Generated assets were independently byte-compared rather than relying on the review's incomplete asset coverage.
- **Final checks: 213 test files / 2,006 tests passed; 22 focused Availability/surge/voice tests passed; newest platform type check build OK; production build passed; Capacitor Android sync and permission-bundle verification passed; all 109 packaged web assets byte-match dist.** The initial two-worker regression run hit two unrelated PGlite setup timeouts while compilation ran concurrently; a one-worker rerun is used to eliminate contention, without changing test expectations or increasing timeouts.

## Current verification matrix

| Scenario | Result |
|---|---|
| Maid-only, Bathroom-only, both | Synthetic UI tests passed; qualifications not modified |
| Separate service schedules | No service dimension in live table; no merge performed |
| Positive, negative, zero, large amounts | Existing pure tests + synthetic visible 320px inputs passed |
| Saved hours, day edits, Same for Every Day, Full Day/Remove All | Exact shared payload tests and synthetic reopen passed |
| English, Hindi, Telugu | Synthetic 320px rendered screen checks passed |
| Actual worker and Admin sessions | Not available; no real hours submitted |
| Native Android physical device/TTS | Not available, not passed |
| Production SQL, publishing, update activation | Not executed |

## Limits and release gates

ADB reports no connected Android devices. The native Gradle SDK and actual signed-in worker/Admin UI sessions are unavailable in this turn. Physical layout, TTS voices, global hosted preview and real saved-hours reopening remain unverified; synthetic local preview is not a substitute. Native assets are synchronized, but this report does not certify a new native APK or physical-device pass. Existing pricing refresh/caching and failure behavior remain unchanged; offline unsupported reads do not produce new amounts.

The service selector removal needs no backend approval or compatibility migration. Release recommendation: frontend ready after final checks; physical Android and real-worker/Admin smoke testing remain required before distribution. No app publication or mandatory update activation is authorized.

## Modified source files

`src/pages/Availability.tsx`; `src/i18n/locales/en.json`; `hi.json`; `te.json`; `src/lib/availabilityVoice.ts`; `src/lib/__tests__/availabilityScreen.test.tsx`; `roadmap.md`; this report. Generated Android public web assets/index are synchronized output, not changes to unrelated functionality. No database function modified.

## Separate compatibility proposal — requires approval

1. Capture the deployed `get_my_service_pricing` wrapper/private-reader definitions and callers in Worker/Admin/User apps.
2. Add backward-compatible service-specific applicability metadata to the read-only private catalogue, reflecting the existing booking trigger (Maid: scheduled+instant; Bathroom: scheduled). Retain existing fields for installed apps; do not modify booking pricing or earnings rules.
3. Test strict parsers, community isolation, both service paths, paid-booking protection and rollback offline.
4. Install only after explicit approval; update Worker display to consume attested per-service applicability, sync and verify actual worker/Android sessions.

Until then, only scheduled-booking estimates are shown; instant applicability is intentionally not expanded from stale metadata. This limits the display, not eligibility or actual earnings.


## Remaining physical and authorized-session checklist

1. On an authorized test phone, open Availability with Maid-only, Bathroom-only and dual-qualified workers. Confirm no service selector, appropriate service lines and no change to qualifications or online/offline state.
2. Confirm configured positive/negative/zero slots; a large value must wrap below the bold time without covering the toggle. Test 320px width and enlarged system text, all three languages, and top/bottom safe areas.
3. Change one day, switch days and return before saving; confirm edits remain. Exercise Same for Every Day, Full Day and Remove All. Save only an authorized worker's desired real schedule; reopen and compare the selected times.
4. Check tap-only voice help, stop, leaving the screen and background behavior with installed Hindi/Telugu voices.
5. Inspect existing Admin availability view and ordinary booking eligibility/dispatch using existing authorized records without creating bookings, beneficiaries or payout activity. Confirm service permissions and shared schedules remain intact.
6. Check pricing-information metadata alignment through the separately approved read-only compatibility correction before expanding instant-booking display. Do not alter booking charging, dispatch or settlement rules.
