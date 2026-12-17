# Authorized Android / release checklist

Physical results: NOT PERFORMED. Desktop browser tests, offline PostgreSQL tests and synchronized assets are not physical-device evidence.

- Install a signed isolated test APK that contains these exact assets; confirm worker account and dedicated staging backend. Never generate real customer bookings, change ratings or financial transactions in production to test this feature.
- On low-end Samsung/Redmi/Realme/Oppo/Vivo, open Home, then Profile: startup and live booking arrival must remain unaffected; only Profile adds history requests.
- Verify three recent rows, full sheet, small fonts/large fonts, 360px layout, screen reader labels and translated Close, English/Hindi/Telugu, offline language switching.
- Test server-positive/negative events, genuine 7-day expiry, recorded-activity expiry, rating/bonus changes, incident deductions/reversal, multiple same-transaction changes and clamp/rounding. Verify explanations do not label normal expiry as a mistake.
- Filters: all/earned/deducted × 7 days/30 days/all time. Load many pages, return to Profile, reopen cached full history, then change the score and confirm active history refresh.
- Slow/stalled/offline network: Profile remains navigable, 6-second history timeout, clear retry action, no continuous retries or background polling; reconnect/manual retry restores actual data.
- Hold a request, logout/account-switch, then release response: no prior-account rows, data or sheet survive. Reinstall does not invent older history.
- Missing migration/current-policy drift/V2 activation: show unavailable status; preserve existing score card and booking behavior.
- Inspect staging history API reconciliation for every worker: opening + exact sum(delta) = current stored score. Investigate false reconciliation; never “repair” by making up events.
- Full signed release, actual physical performance/battery measurements, final Play versionCode verification and owner publishing approval remain separate. Do not enable Mandatory Update.
