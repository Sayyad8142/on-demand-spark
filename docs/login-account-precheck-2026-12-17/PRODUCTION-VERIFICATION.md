# Worker login eligibility — production installation and live verification

Date: 17 December 2026  
Approved scope: only `001_login_eligibility.sql`  
Installed migration: `supabase/migrations/20261217202140_9098891d-1093-48e1-8601-c93efef14d49.sql`

## Installation result: SUCCESS

Before execution, the app configuration was confirmed to target the connected production project `paywwbuqycovjopryele`. The installation and rollback checksums matched their reviewed values, both function signatures were absent, the worker schema matched the contract, no duplicate normalized phone groups existed, and the expected verified-phone permissions and RLS state were present.

The approved migration completed successfully. The installed migration file is byte-identical to the reviewed installation file:

`f7e519837c2eecb0edf4f3506b64bd28b77b74d99ab3eabceb6223c25bb4a415`

Rollback remains unchanged and has not been executed:

`61bcd55f91bf09ac12592520e4c6325dc2f8eb9e96d6c2b1a4fb50a2a275437d`

Generated database types contain only the two new RPC definitions. No worker record, account link, Auth setting, table policy, booking, dispatch, availability, scoring, payout or notification contract was changed.

## Security review

Both functions are installed as stable, pinned-search-path, security-definer functions with the reviewed contract markers. The precheck can be executed by anonymous and authenticated callers; the own-session recheck can be executed only by authenticated callers. Anonymous own-session recheck returned HTTP 401 / `42501`.

The migration linter reported three warnings because these intentional security-definer functions are callable by anonymous/authenticated roles. Supabase's guidance says some findings may be intentional and should be checked against the intended access model. The reviewed contract requires this access, returns only minimal status data, performs no writes, and cannot accept a worker/user identifier for the own-session recheck. Revoking execution would break the approved login flow, so no additional SQL was run. See [Supabase Advisors guidance](https://supabase.com/docs/guides/observability/advisors).

The tool also reported 186 older findings unrelated to this migration. They were not changed or addressed under this approval.

## Live RPC and UI evidence

| Check | Live result |
| --- | --- |
| Reported registered number, 10-digit input | HTTP 200, `{contract_version:1,status:"eligible"}` |
| Same number with country code | HTTP 200, eligible |
| Same number with formatting | HTTP 200, eligible |
| Authorized unregistered test input | HTTP 200, `{contract_version:1,status:"not_registered"}` |
| Invalid number | HTTP 400, `22023 / invalid_phone` |
| Anonymous own-session recheck | HTTP 401, `42501`; refused |
| Actual restricted worker | HTTP 200, restricted; support action shown; zero OTP attempts |
| Unregistered English UI | Automatic Create new account, same number prefilled, requested informational message, zero red alerts, zero OTP attempts |
| Unregistered Hindi UI | Same live handoff and translation; zero OTP attempts |
| Unregistered Telugu UI | Same live handoff and translation; zero OTP attempts |

The unregistered/restricted browser checks used the real backend. An OTP transport guard was installed only as a safety stop in case the app unexpectedly attempted an OTP; it was never invoked. Masked Auth logs independently show **zero SMS OTP requests** from 20:20:00 through 20:24:03 UTC, covering those tests.

Stored legacy phone formats are covered by the isolated PostgreSQL tests because every current live worker phone is canonical. Live legacy input forms all returned eligible for the reported worker.

## Real SMS and masked Auth logs

Test account shown only as `+91 83****1667`.

| UTC timestamp | Masked event | Result |
| --- | --- | --- |
| 20:24:04 | Initial SMS OTP request, `user_recovery_requested`, channel `sms` | HTTP 200 |
| 20:24:04 | Deliberately incorrect OTP | HTTP 403, `otp_expired`; rejected |
| 20:24:36 | Resend SMS OTP request after a second eligible precheck, channel `sms` | HTTP 200 |

The initial request opened Verify OTP with the number masked on screen. Resend restarted the 30-second timer. Exactly two OTP requests occurred in this registered test. No OTP value or full phone number appears in the evidence.

Before and after the test there was exactly one Auth user and one live worker row for the reported normalized phone; the total live worker count remained 51. No duplicate account was created and no account was relinked.

**Successful real-OTP verification and Home navigation are pending the owner's confirmation after entering the latest code in the Worker App.** The SMS send/resend and incorrect-code results are confirmed, but successful Home login is not claimed without that evidence.

## Compatibility and regression checks

- The existing `worker_phone_exists(text)` and verified-phone helper remain installed with their previous authenticated-only permissions. The additive migration did not replace or alter them, preserving the server contract used by older installed Worker App versions.
- Physical testing of an older installed APK remains a device gate; source/server compatibility is not presented as physical-device certification.
- Post-install TypeScript checking passed.
- Post-install focused verification: **4 files / 40 tests passed**, covering the adapter, sign-in, OTP/resend/revalidation and isolated SQL install/rollback security cases.
- Prior complete verification remains: **210 frontend files / 1,957 tests**, **152/152 native tests**, production build, Android sync and 109/109 matching assets passed. No application logic changed during this installation.

## Decision: NO-GO pending final real-login confirmation

The approved backend installation is successful and the primary pre-OTP blocker is removed. Live eligible/unregistered/restricted behavior, real SMS send/resend, zero refused-account OTP, multilingual handoff and masked provider evidence are confirmed.

Full release remains **NO-GO** until:

1. The latest real OTP is verified in the Worker App and Home navigation is confirmed, including the authenticated own-session recheck.
2. Physical Android SMS autofill, cold/warm login and at least one older installed build are checked.
3. Signing and current Google Play versionCode checks are completed in the owner's release environment.

No app publication, Mandatory Update activation, Supabase Auth configuration change, unrelated migration, worker-data modification or account relinking occurred.
