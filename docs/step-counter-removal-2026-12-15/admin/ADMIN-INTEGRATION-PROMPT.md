# Standalone prompt for the Didi Now Admin project

Continue from the actual current Admin source. Do not claim that a disposable copy is production integration.

Apply the supplied `retire-movement-ui.patch` only after confirming the current source revision still matches its expected context; if it does not, rebase only the movement-related changes. Remove movement badges, live step counts, movement subscriptions/warnings and debug panels from Dashboard, Live Bookings, Booking Detail and Bookings List. Use the supplied `bookingLifecycle.ts`, `BookingLifecycleBadge.tsx` and lifecycle tests to display authoritative booking status, actual acceptance/start timestamps, Start-required state and completion. Missing movement telemetry must never be shown as inactivity, no-show or failure. Preserve genuine customer/Admin incidents, availability, dispatch and all scoring behavior.

Do not change OTP policy in this task. The separately documented Admin OTP-completion override remains a release blocker until the owner chooses and approves its policy. Do not change earnings, commission, Cashfree, payout or provider logic. The existing Cashfree beneficiary test failure is documented separately and is excluded from this patch.

Run the complete Admin frontend tests, additional Bun tests, production build, supported typecheck and full Edge test suite. Report actual counts and any inherited failures without weakening tests. Verify the real authenticated Admin screens after merging in the Admin project. Do not deploy functions or publish production changes without separate owner approval.

Package evidence from the Worker preparation snapshot: patch applies cleanly to Admin snapshot `7fd5e01f`; disposable-copy frontend result was 807 Vitest tests + 26 Bun tests, build and typecheck passed; Edge result was 128 pass / 1 inherited Cashfree test failure / 5 ignored. Those are preparation results, not current production Admin certification.
