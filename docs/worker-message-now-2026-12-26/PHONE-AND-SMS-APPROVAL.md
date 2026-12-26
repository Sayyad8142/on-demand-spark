# Worker SMS and physical Android acceptance — NOT RUN

## Separate approvals required

1. Clear Message Now entitlement, signed account pricing, PE/header/template and exact-code compatibility.
2. Resolve shared-project scope: the global Supabase SMS hook cannot identify the originating app; 803 other phone Auth accounts exist. No metadata-based Worker routing shortcut.
3. Approve an isolated provider account/project, designated numbers and SMS count/spend cap. No real SMS now.
4. Implement and verify durable atomic receipt storage in that isolated environment, then approve isolated deployment. No production database or hook changes.
5. Authorize physical phone tests. Existing production-bound APK must not be used to trigger Auth/signup or payments without a separately approved production test.

## Proposed cases for approval

- Use an owner-controlled Indian phone on a dedicated Android device; never use a resident's/worker's number without authorization.
- Request one code, verify the Supabase-generated six-digit string (including a leading-zero fixture in offline tests), check manual entry and SMS Retriever.
- Wrong code → refusal; expired code → refusal; request resend only after the actual Auth cooldown.
- Login to an existing isolated Worker fixture → same Auth user and worker IDs; no approval or availability change.
- New isolated signup → one worker record; bank/UPI Skip; pending approval and OFF remain unchanged.
- Duplicate signup → refused; no account/worker relink. Suspended/blocked fixture → existing restriction behavior.
- Keep an isolated valid session; background and reopen; refresh token synchronization continues without asking for another SMS.
- Simulate token-service failure, send rejection and lost response; no automatic fallback, duplicate sends or invented delivery success.
- Replay a signed hook, concurrently deliver it, interrupt receipt-write; durable journal prevents a second send.
- Roll back isolated hook to the original confirmed Twilio transport; new codes work and existing sessions stay valid.
- Existing UI/update countdown/booking priority stay unchanged. Do not complete real bookings or touch bank/payouts to test SMS.

## Installed APK matrix

Owner supplies actual installed version/build, signing lineage, an oldest-supported build and a dedicated device. Current Worker source has unchanged Supabase send/check APIs; transport-only hook does not inherently require a native update. Verify each installed APK's SMS template/hash/manual entry and session behavior; source evidence is not physical certification.

The current `getSupabaseUrl` guard only accepts the main-project host. An isolated phone build needs a test-only connection adjustment in a disposable build, or separately authorized narrowly scoped production SMS tests. Neither is prepared/approved/executed as a production change now.

SMS template must include the correct 11-character Android app hash for the exact installed signing certificate/package. A debug build's hash must not replace the Play-signed build's hash. Provider must approve any extra static SMS Retriever text in the DLT template; manual entry remains fallback.
