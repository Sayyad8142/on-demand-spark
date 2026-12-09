# W09-04 credential containment — verification required

**Read-only source/history review. No credential value was printed, used, tested against a service or rotated.**

## Evidence

- `supabase/migrations/20251107210023_c9e7e137-1c2f-4918-b94c-a8976dd052f2.sql` still contains two JWT candidates in `HEAD`: one has a `service_role` claim and one has an `anon` claim; both have future expiry values. The privileged candidate fingerprint is `3b25460f1d` (SHA-256 prefix only). It was also present in historical commit `996ed050`.
- A tracked-file scan covered 1,380 paths. The recurring `0a1c9b057e` token is the public anon credential, not a service secret. Other JWT occurrences are copies of that anon credential or the privileged migration candidate.
- Four private-key-pattern matches are non-parseable placeholders/test fixtures, not usable private keys. No AWS access-key pattern was found. This pattern scan is not a substitute for the provider's secret inventory.
- No evidence available to this project proves the privileged credential was rotated or revoked. Its future expiry does not make it safe. Rotation status is **UNVERIFIED**; treat the exposure as active until the backend owner proves otherwise.

## Coordinated containment plan (owner/Admin approval required)

1. Open a credential incident with the Supabase/backend owner. Identify the project and every environment using the exposed key without authenticating with it. Preserve audit evidence and restrict access to the repository history.
2. Inventory all Worker, User App, Admin, Edge Function, scheduled-job and CI secret consumers. Prepare new project keys/signing-key rotation using Supabase's supported procedure and a recoverable configuration backup. Do not rotate only one app or print keys in reports.
3. Stage new secrets in every consumer, test normal authenticated and service-role flows in non-production, then coordinate rollout to avoid downtime. Revoke/rotate the exposed signing credential and old service key. Verify the old privileged credential is rejected and real traffic remains healthy; invalidate sessions where required by the chosen rotation procedure.
4. After revocation, remove the credential from the current migration through the platform-owned migration process and clean repository history using a separately approved, backed-up coordinated history rewrite. Rotate any credential found by the backend owner's broader secret scan.
5. Record owner-approved evidence: rotation time, affected environments, old-key rejection, consumer health, history-cleanup commit and remaining incident actions. Production rotation/history rewriting is outside this source-only approval.

**Release gate:** W09-04 cannot be called fixed until the Admin owner supplies revocation/rotation evidence. No live credential validation was attempted.
