# Final Worker / Admin acceptance coordination

Worker base: 54ad7b6d. Read-only Dashboard snapshot: d6de43ce. Canonical contract copied beside this file. No independently installed SQL, new permission, provider setting, deployment or production data change.

## Compatibility

- Preserve authenticated try_accept_booking(p_booking_id) for legacy readers and try_accept_booking_v2(p_booking_id,p_booking_request_id,p_offer_generation) for readable own integer generations. No new endpoint/grant required.
- The exact offer row provides request identity, generation and expiry. The valid Worker path now omits the extra worker lookup: confirmed live SELECT RLS restricts booking_requests to workers.user_id=auth.uid()::text; Admin-only policy requires is_admin(). Recovery still resolves the session's own worker and verifies assignment.
- Prefer recognized additive Admin code over conflicting legacy error text. Retain existing success/accepted/assignments/retry semantics. ALREADY_ACCEPTED is success only with server success:true; never turn a code alone into assignment.
- Unknown/transient database responses remain recoverable; do not turn them into a race-loss message. Own active-assignment readback refreshes Home without another assignment mutation or repeated first-win effects.
- No client refresh, resumed notification, send-time TTL or queue insertion may create a new offer deadline. Missing expiry must be recovered from the own server row or remain non-actionable.

## Admin-owned gates

The Admin package says prepared, NOT installed. This read does not certify hosted installation, full trigger-chain compatibility or production incident resolution. Do not install the older Worker SQL package alongside the consolidated Admin package. Admin must reconcile cross-writer worker→booking→offer lock ordering, own retry, generation gating and expiry exceptions in its consolidated implementation, then rehearse full restored triggers with all external side effects disabled. Neither package may be independently installed here.

Preserve scheduled pre-dispatch 10 minutes, eligibility, version compatibility during upgrade and the existing reject API. No forcing legacy-off before oldest-supported APK acceptance is certified. Capture safe response code/request_id and server assignment readback for approved end-to-end verification; never tokens, OTPs or customer data.

## Release gates

Physical Android and current/oldest production signature/version evidence are unavailable. Live app-update configuration read this turn reports Android 10.0.11 / 111 (min 111); it does not prove the highest Play track or draft upload. Candidate 116 exceeds that and the prior debug build 115. Owner must confirm the actual Play maximum and sign a production-compatible candidate with the existing key; no production release or force-update approval is implied.
