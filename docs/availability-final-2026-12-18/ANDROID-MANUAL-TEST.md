# Physical Android and authorized-session manual verification

Use the final test APK named in the release report. Expected app version: **10.0.10 (110)**. Use synthetic/test worker accounts only; do not create production bookings, payouts, bank beneficiaries or financial transactions for this check.

## Setup

1. Use a spare physical Android device or an owner-approved test device, not an active worker's only working phone.
2. Transfer the APK and install it, or run `adb install -r <apk-path>` from an authorized workstation.
3. If Android reports an application-signature/update conflict, **stop**. Do not uninstall the production app or erase its data. Use a separate test device or an owner-approved correctly signed build.
4. Record device model, Android version, app version/build and installation result.
5. Prepare authorized test Worker sessions for Maid-only, Bathroom Cleaning-only and dual-qualified workers, plus an authorized Admin session. Use existing communities with different surge settings where available.

## Worker Availability checks

For each qualification type:

1. Open **Availability / When Can You Work?**.
2. Confirm there is **no Select Service section** and no Maid Service/Bathroom Cleaning selector.
3. Confirm only qualified services appear in the explanatory note and slot tags.
4. Confirm the note says Maid applies to instant and scheduled bookings; Bathroom Cleaning applies to scheduled bookings only.
5. On slots with known adjustments, confirm compact tags appear beneath the time range:
   - positive amount: green, up arrow, service name and `+₹…`;
   - negative amount: orange, down arrow, service name and `−₹…`;
   - both services side by side when they fit, wrapping without overlap at 320–360 px widths;
   - zero or inactive adjustments absent;
   - no long estimated-earnings paragraph inside a slot.
6. Confirm amounts match that worker's selected community and the existing Admin configuration. Do not expect another community's amounts.
7. Switch days after changing a toggle but before saving; confirm the unsaved edit is retained when returning to that day.
8. Exercise individual toggles, **Same for Every Day**, **Full Day** and **Remove All**. Save and reopen; confirm the intended shared working hours persisted exactly.
9. Change communities where the test account permits it; confirm only that community's adjustments appear and no duplicate loading loop occurs.
10. Switch English → Hindi → Telugu → English. Confirm labels, tags and buttons translate, the page does not scroll horizontally, and Save remains above bottom navigation and clear of the device safe area.
11. Tap the voice-guidance speaker and then stop it. Confirm speech is tap-started, uses the selected language where the device has that voice, and does not start automatically.
12. Lock/background the phone, reopen it and confirm the selected day, saved hours and compact tags recover without duplicated sections.
13. With a previously loaded screen, enable airplane mode and reopen/refresh. Confirm stale surge hints are not presented as current, availability controls remain usable, and no misleading success is shown. Reconnect and confirm pricing refreshes and tags return.
14. Capture screenshots for Maid-only, Bathroom-only and dual-qualified accounts in all three languages, including a positive, negative, zero and large adjustment where the existing community configuration provides them.

## Admin and compatibility checks

1. Open the same test worker in Admin and compare the saved shared weekday/slot records. Availability remains one schedule per worker/day, not separate Maid and Bathroom schedules.
2. Confirm Admin can still view/manage that availability under its existing permissions.
3. Confirm no service qualification, price, commission, payout, dispatch, booking-eligibility or OTP setting was changed during this test.
4. Where an older installed Worker build is authorized for testing, open Availability and confirm the legacy response remains usable. Do not activate an update or force-upgrade prompt.
5. Repeat with a second authorized community to verify that neither worker sees the other community's pricing or availability.

## Evidence to return

- Installation result and any signature conflict.
- Device/Android/app versions.
- Screenshots and screen recording for the checks above.
- Save/reopen results for each qualification and community.
- Language, voice, offline/reconnect and background/resume results.
- Admin comparison result.
- Any discrepancy, with the exact screen, language, community and slot; do not include bank details, OTPs, customer details or other private records.

Physical-device and authorized-session checks remain **pending** until this evidence is actually collected.
