# Final production-build browser verification — 18 December 2026

## What was exercised

The final source was built with Vite, served as the production build, and exercised with Playwright in headless Chromium. The harness loaded the real application and intercepted Supabase calls with synthetic sessions, workers, communities, availability rows and pricing replies. No production booking, worker, availability, pricing or financial record was created or changed.

Final screenshots are actual renders of that production implementation; their community names and monetary values are synthetic test fixtures, not live worker or community data.

## Visual evidence

| Language | 360 px | 320 px |
|---|---|---|
| English | `Availability-Final-English-360.png` | `Availability-Final-English-320.png` |
| Hindi | `Availability-Final-Hindi-360.png` | `Availability-Final-Hindi-320.png` |
| Telugu | `Availability-Final-Telugu-360.png` | `Availability-Final-Telugu-320.png` |

The existing `Availability-Before-Synthetic-320.png` is the earlier before-state evidence. The final images show the selector removed and compact service/amount tags beneath each time range.

Verified at both widths in all three languages:

- Maid and Bathroom tags are on one horizontal row where they fit, with wrapping available.
- Positive tags are green with an up arrow; negative tags are orange with a down arrow.
- A zero adjustment is absent.
- A large `Maid +₹10,00,000` fixture does not overlap or truncate against the toggle.
- There is no horizontal page overflow and no lengthy estimated-earnings description inside a slot.
- Save remains above bottom navigation.

## Functional scenarios

| Scenario | Result |
|---|---|
| Dual-qualified worker | Maid and Bathroom tags appear together where applicable; applicability notes show Maid instant + scheduled and Bathroom scheduled only. |
| Maid-only worker | Only Maid applicability and tags appear. |
| Bathroom-only worker | Only Bathroom applicability and tags appear; scheduled-only wording remains. |
| Positive, negative, zero and large values | Signed colors/arrows and compact labels passed; zero hidden; large amount does not collide with the toggle. |
| Community-specific pricing | First community and `Second Community` fixtures show their own values (Second: Maid +₹20, Bathroom +₹30); no cross-community tags. |
| Day switching with unsaved edits | The edited slot remains changed when leaving and returning to the day. |
| Full Day / Remove All / Same for Every Day | Controls passed; Same for Every Day produced one seven-row shared availability save. |
| Save and reopen | Seven shared weekday rows persisted, including normalized `07:00:00`; reopening restored them. |
| Duplicate reads | Day/community changes did not issue duplicate pricing fetches. |
| Offline | An aborted pricing request hides stale hints rather than presenting them as current. |
| Reconnect | Returning online refreshes pricing and restores current hints. |
| Background/resume approximation | A browser visibility event preserves the working screen and pricing state. This is not a physical Android background/resume certification. |
| Voice guidance | Tap-only speech and stop behavior passed with a mocked browser speech engine; device voices remain pending. |
| Saved-language cold load | The production build restored and rendered saved Hindi and Telugu, not merely the development server. |
| Legacy pricing reply | A reply without `slot_adjustments_by_service` remains readable and conservatively shows Maid as scheduled-only; installed-client parsing remains compatible. |

## Live production contract checks

Read-only checks confirmed:

- Private reader `worker_pricing_private.my_pricing_v1()` MD5: `8fd571895f069997c30482a904525eb5`.
- Public wrapper `public.get_my_service_pricing()` MD5 remains `a9cea8371b4f4c8fdca3c65aacd54d34`.
- The installed metadata contains `slot_adjustments_by_service`, Maid `instant_and_scheduled`, and Bathroom Cleaning `scheduled`.
- Anonymous execution of the public wrapper is false; authenticated execution is true.
- `worker_availability` still has only `id`, `worker_id`, `day_of_week`, `slots`, `updated_at`, with the worker/day uniqueness contract. No service-specific schedule was introduced.
- Booking-pricing trigger MD5 remains `ef4a0fc0a61ab4ec54e557a563690a2e`.
- Payout-core MD5 remains `c48fceffca89d3195687c4ab7e5fdfa8`.

These checks verify the deployed contract and the production-build consumer against matching fixtures. They are **not** a real authorized Worker/Admin end-to-end session result; no such session can be minted in this environment.

## Regression/build evidence

- Full suite: **214 test files, 2,021 tests passed**, exit 0.
- Production build: passed.
- Capacitor Android sync: passed.
- Android permission/bundle verifier: passed.
- Production `dist` to synced Android asset comparison: **109/109 files present and byte-identical**.
- Generated icon binary churn was reverted after pixel comparison confirmed identical icons; no icon artwork changed.

## Remaining verification limits

- No physical Android device is attached; native UI, voice, background/resume and installation are pending physical evidence.
- No authorized Worker/Admin session is available; real-session qualification, community and Admin smoke checks remain pending.
- Browser offline, reconnect and visibility scenarios are controlled simulations, not radio, OS-process or battery tests.
