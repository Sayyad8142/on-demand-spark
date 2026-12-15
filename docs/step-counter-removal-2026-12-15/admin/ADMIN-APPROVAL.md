# Admin application handoff

Worker/package preparation is approved; production application is not. Read `FINAL-PRODUCTION-APPROVAL-PACKAGE.md` first.

The latest accessible Admin source snapshot remains `7fd5e01f`; the final movement patch applies cleanly to that revision. Previous disposable-copy checks were 807 Vitest tests, 26 Bun tests, production build and typecheck passing. These are preparation results only, not production Admin integration or authenticated-screen certification.

Use `ADMIN-INTEGRATION-PROMPT.md` in the actual Admin project. Rebase if current source differs, rerun all frontend/build/type checks, and verify real booking screens after merge. Missing movement data must never become inactivity/no-show. Preserve genuine customer/Admin incidents, availability, dispatch and scoring.

The scheduled Maid OTP discrepancy is now confirmed as the separate `admin_complete_booking_with_otp` override completing from `assigned` without Start verification. Do not silently change it in the movement patch. Owner must choose and separately approve Start enforcement or an explicit truthful Admin exception before Worker release.

The inherited Cashfree beneficiary test failure is excluded. Its additional GET is the intentional account+IFSC pre-creation lookup; see `../CASHFREE-TEST-ROOT-CAUSE.md` for the proposed strengthened test. No payment code/test/configuration is modified here.

Request separate approval for final database 001/003, one all-worker correction 002, any required Edge deployment, optional legacy no-write endpoints and Worker Play release. Never activate payment or OTP V2 switches as part of retirement.
