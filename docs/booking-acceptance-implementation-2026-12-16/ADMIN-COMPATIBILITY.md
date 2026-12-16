# Worker acceptance telemetry — single Admin coordination handoff

Worker source candidate 10.0.10 / 110. Admin snapshot read: 00bfffe0 (read-only). Worker changes are additive and do not replace Admin functions or execute migrations.

## Wire evidence sent by this release

- Existing `ack-booking-delivery`: unchanged canonical events; optional `client_event_at` (original untrusted observation), `offer_generation` (positive integer from token/payload/exact own request), original `app_state`, installed version/build. Existing signed token first; delivery-only single session fallback. Interaction taps remain intent only. 2xx skipped, negative, stale or unapplied replies do not count as acknowledged evidence. A generation-aware 400 cannot downgrade to legacy attribution.
- Favorite-v1 UUID identity remains separate from numeric offer-v2 diagnostic generation. Neither a dispatch wave nor a deadline is used as numeric generation. Unknown legacy identity remains absent, never guessed.
- Implemented but held OFF by final readiness: `device_info.native_observations` can carry a maximum 12 sanitized local stages on existing native ACK/heartbeat requests. Matching request/generation only on offer ACKs. Events have original timestamps, event IDs, installed version/build, actual foreground/background state, network hints, permission/channel configuration and categorized HTTP result. No tokens, customer text, GPS or bank data. Repeated metadata is supplementary, not a new opportunity or confirmed response.
- Existing `worker-heartbeat`: valid foreground/background plus reason, supported top-level permission aliases, installed build/platform, `device_info.foreground_open_observed`, `activity_source`, observation time. Web metadata includes last-known availability from the existing server-profile cache (`is_available`, `is_busy`, observed_at, source), and (only after the OFF batch gate is enabled) up to 12 queued `diagnostic_observations`. No additional polling.
- Existing secure `report-missed-booking`: bounded own-account retries keep `extra.client_event_at`, generation/deadline and `delivery_verdict: unverified`; exact ownership remains server-enforced. Network/ACK timeout and polling recovery are not proof of failed delivery.

## Verified versus pending

Live read-only catalog confirms `record_offer_ack_v2`, numeric generation and client observation columns, and own-offer diagnostic reference enforcement. Live probes: anonymous ACK 401; invalid-session ACK 403 worker_unresolved; invalid-session heartbeat and report-missed-booking 401. These probes used nonexistent IDs and produced no legitimate booking response or financial action.

Admin snapshot ACK handler accepts these optional fields and logs server `occurred_at` separately. Hosted source bytes/version cannot be retrieved through the available tools; snapshot equality with hosted source is NOT established. Full authenticated worker success paths cannot be verified here: Supabase is externally managed and session minting is unavailable.

`report-worker-diagnostics` returned 404. Its dedicated sender stays OFF. Transport is implemented but final readiness holds native/network batch metadata OFF, but ingestion of native/network event batches into the new Admin module is not confirmed. Do not discard queues based only on an HTTP heartbeat success, infer receipt from popup/acceptance, or claim these metadata batches are already normalized by the Admin module.

## Required work in the separately managed Admin package

1. Normalize the additive batches as supplementary evidence with own-worker/own-offer checks, generation validation, bounded timestamp plausibility, server receipt time, event-ID dedupe and field allowlisting. An invalid client clock is unknown, not authorization; client technical claims never erase an authoritative response.
2. Correct exact server lifecycle mappings (`timed_out`, cancellation/withdrawal, failed/delivery_failed, expired_unsent) without modifying dispatch, health/scoring rules or history. Prevent direct authenticated mutation of statistic timestamps after oldest-installed callers are checked. Audit reproductions intentionally remain, because this Worker release does not resolve shared trigger/policy defects.
3. Remove receipt/open inference from acceptance/popup evidence in the analytics source (preserve legacy health semantics until explicitly migrated). Genuine foreground opens use `record_verified_app_open`, not token refresh/background heartbeat/profile reads. Worker no longer writes client-clock activity on those read/sync paths.
4. Count confirmed accepted/manual rejected responses from authoritative server operations; no tap is a confirmed response. Exclude withdrawn/assigned-elsewhere and unverified/technical expiry conservatively. Retained acceptance survives later completion/cancellation/reassignment. No Worker-created reporting thresholds or disciplinary logic.
5. Preserve legacy endpoint aliases, optional fields, minimum supported app behavior and generation enforcement switches. Do not turn on generation-required or revoke legacy mutation access without compatible released versions.
6. In authorized staging, exercise genuine worker/Admin/customer sessions, stale generations, incorrect clocks and forged IDs without real production bookings/payments. Confirm the new Admin module renders these events before calling synchronization complete.

No shared SQL or Edge deployment is bundled in this Worker handoff. Resolve these items in the separately implemented Admin package rather than stacking duplicate migrations.
