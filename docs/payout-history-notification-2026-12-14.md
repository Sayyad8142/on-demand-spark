# Payout success notification compatibility

## Verified source contract

Read-only Admin snapshot `7fd5e01f`, migration `20261214123642_e0432224-32ac-4b2f-988a-51ebd471cec7.sql`, `enqueue_payout_success_notification`: `amount_inr`, `paid_at` (IST display), `paid_at_utc`, `screen=payout_history`, `route=/earnings/payouts`, `click_action=OPEN_PAYOUT_HISTORY`. Existing `_notify_payout_localized` supplies translated title/body with payment time; `_notify_worker_payout_event` adds worker/payout IDs, event type/status/timestamp. This is source verification, not a captured production push or live database verification.

## Missing pieces corrected

- Fixed protected `/earnings/payouts` route reuses Earnings and its existing PayoutHistorySection, without summary or earnings history above it.
- Existing verified-session Firebase tap handler now requests history navigation; receipt still refreshes only and native remains the only notification presenter.
- Native maps Admin's history screen alias to the existing allowlisted payout destination. Arbitrary payload routes remain untrusted.
- Payout-only navigation waits for WebView readiness, then survives early React startup as a validated memory-only pending value consumed once. Booking navigation, alerts and OTP alarms are unchanged.
- Existing server-localized title/body preserves amount and payment date/time. No local payment computation or additional sender.

## Verification

Synthetic amount/date/time/navigation payloads only. All 77 focused tests pass, covering ownership, safe routes, receive versus tap, cold-start consumption, translations, expiry, duplicate success aliases and existing booking routing. Browser simulations verify foreground, warm navigation and pending-before-React cold page load; guest mode intentionally avoids real account data. Latest platform type validation, production build, Capacitor sync and Android permission verification pass. These checks do not verify Android OS background/killed-app delivery.

## Native release requirement

A new signed Worker Android release is required for page-ready delivery and the native alias change. No deployment, migration or payment is required here. On Mac, update from the connected repository, run `bun install`, `bun run build`, `npx cap sync android`, `bun run android:verify-permissions`, then `cd android && ./gradlew testDebugUnitTest bundleRelease` with existing signing configuration. Java/Android SDK are unavailable in this sandbox, so JUnit compilation and a signed native bundle remain unverified.

Use a simulated Admin PAYOUT_SUCCESS data-only message for the test worker (no payout transaction) on a physical device: foreground, Home/background, process removed from Recents, offline then reconnect, repeated identical payload, and en/hi/te. Tap must open Payout History once and retain server date/time text; another worker's payload must not display. Android force-stop is not equivalent to removing from Recents: OS delivery is not guaranteed until manually reopened. Ensure notification permission/channel enabled, valid login and network for own-worker verification. Read the project's Capacitor/native mobile development blog guidance before packaging.