# Lesson-target and payout-template production preflight — 16 December 2026

Starting source: `2aac7f85`. Scope is limited to the approved `005` lesson-target correction and one isolated payout-template read-policy correction. QR storage, bookings, dispatch, pricing, wallets, payments, payouts, earnings, OTP, attendance, availability, step tracking and bank scanning are unchanged.

## Compatibility evidence

- Current Worker runtime has no `academy_lesson_targets` or `payout_notification_templates` table reader.
- Current User App snapshot `a02a0a6f` has no runtime reader for either table.
- Current Admin Panel snapshot `cfb9555d` has no runtime reader for either table. Its generated schema declarations are not runtime dependencies.
- Worker Academy functionality therefore has no installed base-table dependency to migrate. Administrator lesson-target policies and service-role access remain in place.
- No Admin template-management screen was found. The correction preserves Administrator read access and existing service-role management; it does not introduce new Administrator write privileges.

## Captured `academy_lesson_targets` state

- Rows: **0**. Columns can contain lesson ID, target type and a Worker/community/city/service target value.
- ACL: `postgres=arwdDxtm/postgres, anon=arwdm/postgres, authenticated=arwdm/postgres, service_role=arwdDxtm/postgres`.
- RLS enabled; forced RLS disabled.
- `Admins manage lesson targets`: ALL TO PUBLIC, `USING/WITH CHECK is_admin()`.
- `Workers view lesson targets`: SELECT TO PUBLIC, `USING (true)`.
- Approved `005` drops only the latter policy and revokes PUBLIC/anonymous table privileges. Its targeted rollback restores exactly that captured policy and anonymous grants.

## Captured `payout_notification_templates` state

- **57 rows, 19 keys, three languages**; English, Hindi and Telugu each have all 19 keys.
- Content fingerprint: `ae63c1ca089ae5e29ec2f90611ab1f6c`, calculated from every complete row ordered by key and language.
- Columns: `key`, `lang`, `title`, `body` only.
- ACL: `postgres=arwdDxtm/postgres, anon=arwdm/postgres, authenticated=arwdm/postgres, service_role=arwdDxtm/postgres`.
- RLS enabled; forced RLS disabled.
- Only policy: `Signed-in read payout notification templates`, SELECT TO authenticated, `USING (true)`.
- The isolated correction replaces that policy with `Admins read payout notification templates`, SELECT TO authenticated using `public.is_admin()`. Table grants and every row remain unchanged.
- Targeted rollback removes only the new Admin read policy and restores the captured signed-in read policy.

## Internal notification-service evidence

Both live localization functions are SECURITY DEFINER, pin `search_path` to `public`, and have EXECUTE only for `postgres` and `service_role`:

- `_notify_payout_localized(text,uuid,uuid,text,text,jsonb)`
- `_notify_payout_localized_hold(text,uuid,uuid,numeric,text)`

They read the templates as the function owner and do not depend on a signed-in customer's or Worker's base-table SELECT policy. The production correction does not alter either function, its grants, any template row or notification delivery code.

## Verification boundaries

Isolated PGlite fixtures test anonymous, customer, Worker, ordinary Administrator, privileged Administrator and service-role behavior, including all 19 keys in all three languages and simulated hold notifications. No real booking, payment, payout or notification is initiated. Production verification uses policy/ACL inspection, anonymous API behavior, content fingerprints and privileged read-only checks; no authenticated production session is available.
