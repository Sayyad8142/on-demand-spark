# Test Booking eligibility correction and controlled activation

## Current status

Source correction: **complete**. Deployment, Firebase validation and real delivery: **not performed**. The hosted sender still answers HTTP 503 `{sent:false,reason:"approval_required"}` to the explicit invalid-login refusal probe, and the production practice journal still has zero attempts. No SQL, hosted function, secret, publication or mandatory-update change was made.

The new client release candidate has no named-login or build-key restriction. Its send control uses the authenticated own-device path, but the hosted `PRACTICE_PUSH_SENDER` setting remains the authoritative emergency switch. A client build cannot enable a server that is OFF.

## Eligibility audit and authoritative rules

The existing app policy uses `approval_status` and `availability_requires_approval`, including the legacy exemption for existing workers awaiting individual Admin review. Existing account restrictions also use `is_blocked`, `is_active`, `blocked_until` and `deleted_at`. The corrected staged sender reads those existing fields; it creates no new approval system and does not change login, availability or dispatch.

A read-only production check found that the old shared `worker_approval_allows_online` definition still has the historical legacy-rule shape. The current Worker UI explicitly refuses suspended workers, and the staged approval policy also excludes suspended workers. The practice sender follows that current required behavior directly and never weakens the database helper or real dispatch.

| Own verified account state | Practice push result |
|---|---|
| Approved, active, not blocked/deleted | Allow if own Android device and real-work checks pass |
| Legacy pending review with `availability_requires_approval=false` | Allow under the existing exemption |
| Pending with approval required | HTTP 403 `approval_pending` |
| Rejected, including legacy-marked | HTTP 403 `approval_rejected` |
| Suspended, including legacy-marked | HTTP 403 `account_suspended` |
| `is_blocked=true` or future `blocked_until` | HTTP 403 `account_blocked` |
| `is_active=false` | HTTP 403 `account_inactive` |
| Deleted, ambiguous/missing linkage, null/invalid safety fields | Refuse; no claim or Firebase call |
| Eligibility read fails | HTTP 503 `eligibility_unavailable`; no claim or Firebase call |

Eligibility is read after verified authentication and request validation, before device lookup and before the durable attempt claim. It is read again after the claim and before Firebase. Real-work state and the current own-device token are also rechecked. A concurrent account downgrade is recorded as a failed practice attempt and is never sent.

## General-worker release candidate

- Deleted `src/lib/practiceTestBuild.ts` and its outdated test; removed its use from `TestBooking.tsx`.
- `PRACTICE_PUSH_ENABLED=true` prepares the normal client release candidate. The server remains OFF until controlled physical verification and final rollout approval.
- The optional server pilot pair remains supported for controlled testing. With neither pilot setting present, every authenticated worker is still restricted to the worker's own verified linkage and current active Android registration.
- The client submits only `practice_id`, `expires_at` and `device_token_sha256`. Worker IDs, raw tokens, booking IDs, OTPs and prices remain forbidden.
- Friendly refusal messages are available in English, Hindi and Telugu.
- The existing three claims per rolling hour, one outstanding attempt, duplicate protection, atomic journal, 60-second expiry and no automatic resend after uncertainty are unchanged. Consider six per hour only after physical evidence; no journal SQL was changed.

## Owner-controlled backup and deployment

This session has the Supabase CLI but no authorized Supabase access token. The approved backup command was attempted and refused with “Access token not provided.” Do not paste an access token, service-account JSON, database password, raw FCM token or session JWT into chat.

Use an authorized owner machine or the Lovable editor/Supabase Dashboard. The official references are [Supabase's Dashboard function guide](https://supabase.com/docs/guides/functions/quickstart-dashboard), [secret management](https://supabase.com/docs/guides/functions/secrets) and [single-function deployment](https://supabase.com/docs/guides/functions/deploy).

### 1. Back up the currently hosted sender

Select the connected Didi Now Supabase project (`paywwbuqycovjopryele`). On an authorized machine, use a secure temporary folder outside the repository:

```bash
mkdir -p /secure/practice-backup/supabase
supabase login
supabase functions download send-practice-notification \
  --project-ref paywwbuqycovjopryele --use-api \
  --workdir /secure/practice-backup
rg --files /secure/practice-backup/supabase/functions/send-practice-notification
```

Confirm that the download contains the hosted entry point and every local dependency it imports. Open the downloaded files and verify that they are the hosted source, not files copied from this repository. Record file hashes and keep the backup unchanged. A successful deployment response is not proof of a backup.

### 2. Confirm OFF and preserve controlled-pilot settings

In Supabase Dashboard → Edge Functions → Secrets, or Lovable editor → Project Settings → Secrets, review the existing names without disclosing values:

- `PRACTICE_PUSH_SENDER=off`
- `PRACTICE_PILOT_USER_ID` and `PRACTICE_PILOT_TOKEN_SHA256`: retain the existing authorized pair for the bounded pilot. If selecting another worker/device, derive the lowercase fingerprint through an authorized secure Admin process; never copy the raw token into chat.
- `FIREBASE_SERVICE_ACCOUNT_KEY`: verify only through the secure setting inventory/provider test; never print it.

The CLI also supports an explicit OFF setting on an authorized machine:

```bash
supabase secrets set PRACTICE_PUSH_SENDER=off \
  --project-ref paywwbuqycovjopryele
```

### 3. Deploy only the corrected sender while OFF

Copy the reviewed self-contained staged folder into an isolated deployment folder, not another function:

```bash
mkdir -p /secure/practice-deploy/supabase/functions
cp -R docs/test-booking-training-2026-11-11/sender/staged/send-practice-notification \
  /secure/practice-deploy/supabase/functions/
supabase functions deploy send-practice-notification \
  --project-ref paywwbuqycovjopryele --use-api --no-verify-jwt \
  --workdir /secure/practice-deploy
```

`--no-verify-jwt` preserves the reviewed configuration: every request is verified inside the handler through Supabase Auth. Never use `--prune`, deploy all functions or run the historical journal SQL. After deployment, repeat the invalid-login refusal check and confirm `approval_required`, zero new attempts and no Firebase call.

### 4. Authorized Firebase validate-only check

1. Install the new controlled-test APK on the authorized pilot worker's registered Android phone and sign in normally.
2. Set `PRACTICE_PUSH_SENDER=validate` through the secure settings workflow and redeploy only this same function if the hosting workflow requires it for configuration refresh.
3. Tap Send Test Notification once. The expected journal outcome is `validated`; Firebase delivers nothing in this mode. Provider validation is not phone receipt.
4. On any refusal or uncertainty, restore `off` and stop. Do not automatically retry an uncertain attempt.

### 5. Bounded real delivery and immediate OFF restoration

Only after validation passes, set `PRACTICE_PUSH_SENDER=on` for the authorized pilot window. Follow `PHYSICAL-ANDROID.md`: record provider acceptance separately from actual receipt, overlay, sound, vibration, countdown and actions. Check another authorized worker receives nothing and compare operational/financial records before and after.

Immediately after the bounded window, set `PRACTICE_PUSH_SENDER=off` and refresh only this function's deployment if required. Confirm the endpoint again refuses with `approval_required`. General sending remains OFF pending the owner's final rollout decision.

## General-worker activation plan after physical evidence

1. Review the device evidence, two-worker non-receipt and unchanged production records.
2. Obtain final rollout approval. Only then remove both optional pilot restrictions together through the secure settings workflow; never remove just one.
3. Set `PRACTICE_PUSH_SENDER=on`, deploy only the corrected sender and verify an approved worker plus an eligible legacy worker. Verify every refused state remains blocked.
4. Release the new Android package and publish web assets only under their separate approvals. Do not activate a mandatory update as part of practice activation.
5. Revisit six attempts/hour only with observed training needs and abuse/volume evidence. Changing it requires a separately reviewed journal change.

## Rollback

- **Stop sending:** set `PRACTICE_PUSH_SENDER=off`; refresh only the practice function if required and verify HTTP 503 `approval_required`.
- **Source rollback:** deploy the fresh hosted backup captured in step 1, only for `send-practice-notification`, while OFF. Never substitute this repository's old copy for the fresh hosted backup.
- **Client rollback:** restore the previous frontend practice files and create a new package if needed; native practice expiry/own-device checks continue to bound already accepted messages.
- **Database:** no rollback is required or authorized because this correction executes no SQL and changes no production business object. Do not drop the existing practice journal.
