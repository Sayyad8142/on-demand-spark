# OTP V2 gateway — compatible security correction specification

**Status: preparation only; no hosted source or production setting changed.**

## Whether the newer gateway is active

- `src/lib/otpV2.ts` sets `OTP_V2_CLIENT_ENABLED_DEFAULT = false`. Normal workers therefore use the legacy `complete-booking-with-otp` path.
- V2 is used only after an explicit per-device `localStorage.setItem("otp_v2_client", "1")` override or a future separately approved default change.
- The Worker App calls `otp-v2-gateway` only in that V2 mode. A legacy completion is allowed in V2 mode only after the same gateway response says `LEGACY_BOOKING`.
- Admin's read-only report confirms that the live V2 completion dependency `verify_booking_completion_otp_hash` is absent. V2 closing completion therefore cannot be confirmed working live today.

## Why no replacement RPC is invented here

The hosted gateway source, V2 credential table/hash contract and the missing RPC's exact argument/return signature are not present in this repository. Guessing them could bypass hash verification, create a second completion path, or break every V2 completion. No `004` migration and no hosted gateway replacement are included.

## Required Admin correction before enabling V2

1. Preserve the existing authenticated gateway entry point and resolve the worker only from the verified session. Recheck current assignment inside the database transaction.
2. Refactor the hosted V2 `verify_completion` operation and the legacy verifier to share **one transactional database completion engine**. Credential adapters may differ (legacy plaintext customer code versus V2 hash), but completion evidence, attempt counters, Start OTP enforcement and booking update must not diverge.
3. The V2 credential adapter must verify the entered code against the authoritative V2 hash inside trusted database code. It must never return the hash or OTP to the Worker App and must never accept a client-supplied `otp_match` boolean.
4. Reuse the booking-wide counters in `closing_otp_attempts`: five wrong attempts → 15 minutes, three-second spacing, ten lifetime wrong attempts → Admin recovery. Reassignment must not clear them. The booking row must remain locked while checking assignment, limits, Start OTP and completion.
5. Preserve V2 response codes expected by `src/lib/otpV2.ts`: `INCORRECT_OTP`, `LOCKED`, `LIFETIME_LOCKED`, `START_NOT_VERIFIED`, `NOT_CURRENT_ASSIGNMENT`, `TERMINAL_BOOKING`, `INVALID_STATUS`, and `OTP_V2_OPERATION_FAILED`. Do not convert these failures into `LEGACY_BOOKING`.
6. When `start_otp_required=true`, require authoritative Start OTP evidence (`started_at` and started state) before completion. Unflagged legacy bookings keep their existing completion states.
7. OTP verification may authorize only the booking transition. Do not insert `worker_payouts` in the gateway or restore a missing payout for historical bookings. Existing authoritative database/payout triggers remain solely responsible for earnings and payouts.
8. Keep V2 disabled by default until isolated tests with real V2 hash fixtures pass, including parallel requests, reassignment, both lock thresholds, Admin reset, Start OTP, replay, cancelled bookings and a historical completed booking with no payout.

## Evidence required from Admin

Provide the current hosted `otp-v2-gateway` source, the exact V2 hash schema and the expected `verify_booking_completion_otp_hash` signature. Then prepare the shared-engine refactor as a separate Admin-reviewed migration/function package. Do not enable the Worker App V2 switch merely because the missing RPC name has been created.
