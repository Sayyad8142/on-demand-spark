# Approved production deployment preflight — 2026-12-16

Starting source: `30e1d483` on `main`, one local commit ahead of `origin/main`. No QR storage migration or bucket change is included in this deployment.

## Compatibility

| Protection | User App | Worker App | Admin Panel | Decision |
| --- | --- | --- | --- | --- |
| `admin-token-health` | No caller found. | Existing installed bundles contain the diagnostic page; versions before `30e1d483` do not send an Admin session. Current source sends it. Normal Worker flows do not call this endpoint. | No caller found. | The live endpoint already matched the secured handler before this deployment: anonymous `GET limit=0` returned 401/`Unauthorized`, and `POST limit=0` returned 405/`Method not allowed` with zero Worker rows. No redeployment was attempted. Older installed diagnostic pages require the updated source; this pre-existing condition was not caused by this deployment and must not be fixed by restoring anonymous access. |
| Quiz answer protection | No quiz-table or quiz-RPC caller found. | No academy caller found in current source or installed bundle; the live quiz table is empty. | Existing Admin management policies and grants remain. | Compatible; deploy independently. |
| Ingestion restriction | No reader found. | No reader found. | No reader found. Service-role access remains. | Compatible; deploy independently. |
| Active FAQ restriction | Current screen uses local FAQ content, not the table. | No FAQ-table caller found. | Existing Admin policies and grants remain. Public active FAQ reads remain. | Compatible; deploy independently. |

Live Admin-session verification is unavailable in this environment. Authorization matrices are covered by isolated tests; production verification uses anonymous requests, policy/grant inspection and privileged read-only checks without changing data.

## Captured live database state

### `academy_quiz_questions`

ACL: `postgres=arwdDxtm/postgres, anon=arwdm/postgres, authenticated=arwdm/postgres, service_role=arwdDxtm/postgres`. Rows: 0.

- `Admins manage quiz`: ALL TO PUBLIC, `USING (is_admin())`, `WITH CHECK (is_admin())`.
- `Workers view quiz questions`: SELECT TO PUBLIC, `USING (true)`.

### `academy_worker_progress`

ACL: `postgres=arwdDxtm/postgres, anon=arwdm/postgres, authenticated=arwdm/postgres, service_role=arwdDxtm/postgres`.

- `Admins manage progress`: ALL TO PUBLIC, `USING (is_admin())`, `WITH CHECK (is_admin())`.
- `Admins view progress`: SELECT TO PUBLIC, `USING (is_admin())`.
- `Workers view own progress`: SELECT TO authenticated, `USING (worker_id::text = current_worker_id())`.
- `Workers insert own progress`: INSERT TO authenticated, `WITH CHECK (worker_id::text = current_worker_id())`.
- `Workers update own progress`: UPDATE TO authenticated, `USING (worker_id::text = current_worker_id())`.

`get_academy_lesson_quiz` and `submit_academy_lesson_quiz` did not exist before deployment.

### `events_ingestion`

ACL: `postgres=arwdDxtm/postgres, anon=arwdm/postgres, authenticated=arwdm/postgres, service_role=arwdDxtm/postgres`. Rows: 1.

- `events_ingestion_public_read`: SELECT TO anon/authenticated, `USING (true)`.

### `faqs`

ACL: `postgres=arwdDxtm/postgres, anon=arwdm/postgres, authenticated=arwdm/postgres, service_role=arwdDxtm/postgres`. Rows: 4; active rows: 4.

- `admin_write_faqs`: ALL TO PUBLIC, `USING/WITH CHECK is_admin()`.
- `faqs_admin_all`: ALL TO authenticated, `USING/WITH CHECK is_admin()`.
- `faqs_public_read`: SELECT TO anon/authenticated, `USING (is_active = true)`.
- `public_read_faqs`: SELECT TO PUBLIC, `USING (true)`.

## Captured function version

The secured diagnostic source is recoverable at commit `30e1d483`:

- `supabase/functions/admin-token-health/index.ts`: SHA-256 `a65216ea17a9dbb2e047f69dfd28c34a8dfb9c14b4d3341be12e073cfe16f40b`.
- `supabase/functions/admin-token-health/handler.ts`: SHA-256 `8f9f7a75e0af6905dcf44834fd09e64edd6a529368760d9117051a52e476351b`.
- `supabase/functions/admin-token-health/load.ts`: SHA-256 `336e705744bf4228ff6ca9635e17dc20f4aaffd70e886a0abba2f4aba1d861cc`.
- `supabase/functions/_shared/adminAuth.ts`: SHA-256 `262f30eed9e8aa38c24213f4550051b183799ac585126d1fb665b11d0bce9add`.

The live behavior fingerprint matches the reviewed handler, but the deployment source itself is not downloadable with the available tools. Do not redeploy the legacy anonymous source as a rollback; it would reopen the confirmed exposure.

## Rollback verification

Each database protection has an isolated targeted rollback file beside this record. Rollback restores only the captured policies, grants and function absence for that protection. It does not touch QR storage, bookings, pricing, payments, payouts, availability, OTP or app content. The combined rollback and verification scripts remain in the parent package.
