# User App compatibility handoff — source only

This directory is a complete file-level handoff for the separate `user-didi-now5` project. Nothing here is applied to that project or production. It changes data readers only: no price, discount, wallet, Razorpay, booking, OTP or payout calculation is modified.

## Why the own-size RPC changed

The original `get_my_flat_size()` database proposal used `auth.uid()`. The current User App signs in with Firebase and its Supabase browser client is anonymous, so that proposal would not authenticate the customer. It has been removed. The replacement `get-my-flat-size` Edge Function verifies the Firebase token, derives `profiles.firebase_uid`, and only then constructs its service-role client to read the linked flat. It accepts no customer or flat ID.

## Files to copy in the User App project

- `src/hooks/useFlats.ts` — public five-field `get_community_flats` RPC, preserving PHF/villa null-building and apartment building scoping, cache keys, sorting, cancellation and failure behavior.
- `src/lib/flatSizeClient.ts` and `src/hooks/useFlatSize.ts` — verified own-size transport, account/flat-change invalidation, stale-response cancellation and no stale size after failure.
- `src/hooks/useAppConfigFlags.ts` — direct and proxied `get_public_app_config` RPC only; default-hidden behavior and cache timings unchanged.
- `src/hooks/useBookingPauseFlags.ts` — the same allowlisted RPC, strict pause flags/messages and fail-open transport behavior unchanged.
- `supabase/functions/get-my-flat-size/{index,handler}.ts` — verified read endpoint; no booking/payment dependencies.
- `tests/` and `handler_test.ts` — isolated reader/ownership regressions.

After Stage A is deployed, regenerate the User App Supabase types and remove the two documented temporary `as any` RPC casts. Do not edit generated types by hand.

## Approval-gated release order

1. Capture live policies/grants and verify that the separate Admin `001_flats_access` / `002_app_config_privacy` package has **not** been deployed. This handoff is not stack-compatible with that package.
2. With separate approval, apply `007_flats_public_catalogue_PROPOSED.sql` and `008_app_config_public_projection_PROPOSED.sql` (Stage A only). They add readers and change no existing table access.
3. With separate approval, deploy only `get-my-flat-size` from the User App project. Verify anonymous/customer-A/customer-B cases with synthetic staging accounts; no real booking or payment.
4. Copy the reader changes and tests into the User App project, regenerate types, run focused and full regressions, then publish its web release through the owner's normal process.
5. Build and release updated Android and iOS native apps because installed native readers cannot be changed by a web refresh. Version bumps/signing/upload are owner-controlled and are not prepared here.
6. On the oldest supported physical Android/iOS versions, verify startup, existing login, new registration, community/tower/flat selection, own flat size, Maid/Bathroom instant and scheduled admission, wallet-only/Razorpay/mixed payment using simulated transactions, booking pauses, maintenance and mandatory updates. Also smoke-test the oldest supported Worker and Admin sessions.
7. Only after the owner decides which older native versions remain supported, separately approve `007B` and `008B`. Apply each independently and verify immediately. Keep the targeted Stage B rollbacks ready.
8. If any regression occurs, roll back only the affected Stage B migration. Stage A rollback is needed only after Stage B is rolled back or was never applied.

## Isolated verification

The files were copied over a disposable User App snapshot with installed locked dependencies. All reader tests run with mocks; no production calls or real payments occur.

```bash
for f in address-catalog booking-pause flat-size-client app-config-flags public-access-reader-contract profile-address-selection profile-flat-link; do
  bun test "tests/$f.test.ts" || exit 1
done
deno test --allow-env supabase/functions/get-my-flat-size/handler_test.ts
deno check supabase/functions/get-my-flat-size/index.ts
```

Historical source is not present in the read-only snapshot. Current source and candidate native metadata were inspected, but old store binaries and their bundled source were not. Therefore physical oldest-supported-app verification is a mandatory release gate, not a claim made by these tests.
