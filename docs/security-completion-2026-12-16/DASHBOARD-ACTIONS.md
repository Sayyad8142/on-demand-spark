# Exact dashboard actions and holds

External Supabase project: paywwbuqycovjopryele. These are recommendations/manual actions, NOT changes performed in this run.

| Area | Recommended setting/action | Gate/rollback |
|---|---|---|
| Authentication → Email/password security | Leaked password protection **ON**, if the plan supports it; minimum password length **at least 8** for new passwords | Test actual Admin login/reset/signup first. This does not change existing passwords or phone OTP. Restore prior setting on a confirmed regression. Pro plan availability: https://supabase.com/docs/guides/auth/password-security |
| Authentication → Email provider → Email OTP expiration | **900 seconds** recommended, strictly below 3600 | Recommendation, not an application requirement. Confirm actual magic-link/reset/email-code delivery timing before applying; restore captured prior expiry on regression. Do NOT change phone OTP, booking OTP, Start/End or session JWT expiry. https://supabase.com/docs/guides/auth/auth-email-passwordless |
| Project Settings → Infrastructure/database upgrade | Upgrade to the **latest security-patched version offered by the dashboard**, not a guessed version | Current advisor names 17.4.1.074. Owner-controlled maintenance: verify latest physical backup/recovery, extensions and staging migration/connection checks; allow outage window. Do not trigger a full restoration. https://supabase.com/docs/guides/platform/upgrading |
| Storage → worker-upi-qr | **Public OFF only after signed-image clients/writers released and old consumers retired** | Keep Public ON now. Preserve 5 objects and owner-folder policies. Add reviewed Admin SELECT; remove only public QR SELECT. Capture previous policies/flag and restore them immediately if legitimate image reads regress. Never delete objects. |
| SQL Editor | 007B then verify; 008B then verify, individually, only after release/retirement gate | Stage A RPCs already live. Do not rerun 001/004/005/006/010–013 or score migrations. Refuse conflicting Admin views/private config package. Targeted rollbacks in security-phase1 package. |
| Edge Functions | Deploy User get-my-flat-size and signed customer/Admin image readers FROM their owning projects after tests | Verify Firebase/Supabase identity and CORS; no arbitrary IDs. Production probes must not create records or money. |
| API settings | No global exposed-schema changes, no broad grant revocation | Can break installed apps and service workflows. Review remaining definer grants individually. |

## Cannot be certified here

No live Admin/customer/Worker session, store-binary history, physical Android/iOS device or dashboard management credential is available. Neither the two new client releases nor old-app retirement can be completed from a read-only cross-project snapshot. Current report lists these as unresolved gates. Do not mark risks resolved merely because a scanner row vanishes.
