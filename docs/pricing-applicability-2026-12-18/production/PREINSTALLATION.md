# Approved installation: pre-installation snapshot

Audit: 2026-12-18 08:23:07.893349 UTC. Owner explicitly approved installation of only the staged read-only metadata correction; no publication or update activation is approved.

The approved SQL SHA-256 is `12df6aca4300e58906e2a30643e790df1ba3255bc07485e961de89dd5af4eaf0`. Submit its full contents unchanged. Its transaction verifies the following four production fingerprints before replacing only the private pricing reader:

| Function | Confirmed current MD5 |
| --- | --- |
| worker_pricing_private.my_pricing_v1() | c0ce090231dabd40b3281d5837f7e6af |
| public.get_my_service_pricing() | a9cea8371b4f4c8fdca3c65aacd54d34 |
| public.enforce_booking_flat_size_and_price() | ef4a0fc0a61ab4ec54e557a563690a2e |
| public._create_worker_payout_core(uuid,text) | c48fceffca89d3195687c4ab7e5fdfa8 |

All four match the previously captured `BEFORE-*.sql` definitions. The private reader has no service-specific metadata yet. It is postgres-owned, STABLE, SECURITY DEFINER, with `search_path=pg_catalog, public`; its only identified function caller is the public `get_my_service_pricing()` wrapper. The wrapper is STABLE/SECURITY INVOKER with the same fixed search path. Both have owner/authenticated/service_role execution privileges only. Anonymous execution and private-schema usage are false; authenticated execution and private-schema usage are true. The original pricing trigger remains attached to bookings. No security or compatibility drift was found.

Active pricing rows remain Maid 49 (14 positive, 13 negative, 22 zero) and Bathroom Cleaning 29 (17 positive, 12 negative, zero zero-valued rows). This installation does not touch any pricing table or row.

Isolated rollback is `../ROLLBACK.sql`, restores only the original reader and refuses to overwrite an intervening reader edit. It expects installed reader MD5 `8fd571895f069997c30482a904525eb5`. No rollback has been executed.

Live Worker/Admin sessions and physical Android are unavailable. Do not impersonate workers by setting auth claims in production. Post-install checks must distinguish function-definition/permission verification from a genuinely authenticated worker RPC response.
