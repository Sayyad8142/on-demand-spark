# Physical Android verification matrix

No physical-device verification has been performed. Use an isolated approved test worker and synthetic bookings only; never test by sending to real workers or customers.

## Devices and upgrades

- Samsung: current Android 15/16 device, including one device with battery optimization enabled.
- OPPO: Android 15, matching the previously observed CPH2871 class where possible.
- vivo: Android 9 or the oldest supported available device, plus a current vivo device if available.
- Xiaomi: current MIUI/HyperOS with battery and background-start restrictions available.
- Upgrade path: install 10.0.01 or 10.0.02, reproduce the old ACK incompatibility without sending customer data, then upgrade to the candidate build and verify registration and ACK recovery.

## Required scenarios on each OEM

| Scenario | Expected result and evidence |
|---|---|
| Foreground, unlocked | One popup/card only; `fcm_received`, queue insertion, tray and visible-popup diagnostics; no duplicate sound. |
| Background, screen on | High-priority tray remains; overlay only if Android/OEM permits; no unsupported activity launch. |
| Screen locked | Tray remains; no false `worker_seen`; popup evidence only if actually drawn. |
| Screen off | FCM processing and durable receipt ACK if delivered by the OS; no claim when delivery is unconfirmed. |
| App removed from recents | OS-dependent FCM behavior recorded honestly; tray fallback remains where delivered. |
| Force stopped | No promise of FCM delivery until the worker opens the app; no automatic workaround. |
| Device restarted | Token/boot synchronization and queued ACK retry; no stale popup or sound. |
| Offline at receipt, then reconnect | Booking-specific ACK persists and succeeds after reconnection; no duplicate event insertion. |
| Expired login | Signed ACK works; refused token gets one tokenless verified-session retry; Accept requires valid worker login. |
| Notification permission denied | No tray claim; compact existing permission instructions appear; availability and dispatch do not change. |
| Overlay permission denied | Tray fallback remains; `overlay_blocked` is recorded; no second popup or sound. |
| Battery optimization enabled | Actual OEM behavior recorded; instructions only, no availability/dispatch penalty. |
| Same request reopened with later deadline | New generation replaces expired/stale local entry; exact duplicate stays suppressed; original deadline is never extended locally. |
| Delayed original after retry | Older deadline cannot replace the retry or reopen Accept/Reject. |
| Accept already in flight | Retry cannot replace the visible offer; one atomic server acceptance attempt only. |
| ACK 200 skipped/request_not_found | Not counted as delivery; terminal local outcome, no false worker-visible state. |

Capture only sanitized diagnostics: app/build, Android/device, app state, lock, network class, permissions, battery state and HTTP category. Never capture access tokens, FCM tokens, ACK tokens, OTPs, customer names, flat numbers or response bodies.
