# Authorized physical-device checklist — all physical results pending

Use explicitly authorized isolated workers A/B and a separate test sender. No test pushes to real production workers. Master remains OFF for real workers; use an Admin-owned allowlisted pilot only after separate approval. No financial transactions or unintended customer bookings.

| Device | Cold/warm open | Token rotation/reinstall | Background/locked/recents | Offline/reboot/battery saver | Permissions/overlay | Account switch/logout |
|---|---|---|---|---|---|---|
| Samsung | Pending | Pending | Pending | Pending | Pending | Pending |
| Redmi/Xiaomi | Pending | Pending | Pending | Pending | Pending | Pending |
| Realme | Pending | Pending | Pending | Pending | Pending | Pending |
| Oppo | Pending | Pending | Pending | Pending | Pending | Pending |
| Vivo | Pending | Pending | Pending | Pending | Pending | Pending |

## Evidence to collect per scenario

Record model, Android/OEM version, app version/build/hash, test account alias (not phone/token), notification/overlay/background permission state, network, reminder ID, original observed and received times, same-device lease and all actual lifecycle steps. Record lost/delayed steps as unknown. Screen recordings must contain no credentials or customer data.

1. Cold start/login, warm resume and reopening: visible unlocked foreground original time, separate server receipt, no heartbeat/FCM/boot opening. Offline24h opening then later upload retains original time; older upload never replaces newer observation. Unknown remains unknown.
2. Current Firebase token on every foreground; healthy unchanged token causes no delete/regenerate or timestamp rewrite. Force rotation/reinstall only on an authorized test installation; session refresh/reconnect yields correct worker registration. Two devices A-old/A-new: retired old device cannot overwrite/clear new lease. Backend device fencing pending until Admin implementation.
3. Missing/invalid token: no attempted push to that token; deduped appropriate follow-up. Logged-out is distinct. Expired token cannot receive the very reminder intended to repair it; next authenticated open is required.
4.72h threshold and repeat cap;09:59/10:00/17:59/18:00IST; worker/Admin pause and slots. Unknown opening never eligible. Use fixtures, not time changes on real workers.
5. Overlay allowed -> existing reminder overlay only; denied -> standard notification. Notification denied -> no false display. No full-screen intent, wake-lock or intrusive permission request. English/Hindi/Telugu text and Open Didi Now App action.
6. Closed/background/recents-removed/phone locked -> actual device receipt/display evidence, tap -> correct Home once ready; tap not counted as opening before visible authenticated React. Dismiss -> separate event. Actual open removes reminder card/overlay, not booking/OTP notices. Duplicate same reminder produces at most one presentation.
7. Isolated live offer, active job, Start/End OTP pending while reminder identity/verdict is stalled: booking/OTP wins and any visible reminder yields. Do not change existing offer/OTP/dispatch rules or timing.
8. Logout while identity/token/evidence is pending; A->B->A rapid switching; delayed old token callback; no cache restoration, no new-user attribution or reminder navigation. Language persists. Existing account-delete/sign-out entry points use shared cleanup.
9. Offline→online, temporary server errors, response loss, auth refresh and interrupted app: finite retries/no continuous polling; event UUID and original observation preserved. Compare server evidence to device recording, not Firebase acceptance.
10. Battery saver/restricted background/deep sleep, no Google Play Services, reboot, force-stop and denied permissions: distinguish Android-prevented vs best-effort. Force-stopped apps generally require manual opening; no claim of bypass.
11. Low-end device benchmark: compare previous reviewed build/current candidate with identical account/network: time to Home and live booking, startup requests, token retrieval/write counts, CPU/RSS, idle/background wake-ups and battery usage. No measurements have been made on physical devices here.

Pass gates: all relevant rows evidenced, original-time accuracy, device fencing, booking priority, no false recovery, no abnormal wake-ups, signed/installed build parity, Admin master OFF for everyone else. Then request separate controlled activation approval.
