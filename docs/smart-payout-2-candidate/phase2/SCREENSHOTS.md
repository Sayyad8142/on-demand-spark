# Screenshot guide — synthetic sample data only

All money, booking IDs, references, times and event messages in these pictures are labelled fixture data, not evidence of a live payout. No actual worker session was used.

- `boundary-0-en.png`: next instant opportunity, three remaining, no transfer countdown.
- `boundary-3-en.png`: next daily plan, seven opportunities remaining, original three instant segments complete.
- `boundary-10-en.png`: next weekly plan, ten booking segments complete, bank upgrade guidance.
- `bank-en/hi/te.png`: daily bank plan in each language.
- `checking-en.png`: bank review preserves the original UPI next plan.
- `mixed-breakdown-en.png`: prior daily earnings and weekly earnings keep separate due times; daily shown earliest.
- `grace-approved-en.png`: backend-approved deadline, continued daily bank eligibility.
- `completed-bookings-en.png`: daily and weekly original classifications side by side.
- `booking-3-original-instant.png` and `booking-10-original-daily.png`: exact boundary booking classifications.
- `weekly-history-en.png`: one successful transfer with daily plus weekly members and exact included amounts/reference.
- `signup-bank-en.png`: scanner at top, Camera/Gallery, manual fields; no submission.
- `signup-upi-disabled-en.png`: collection OFF, Skip remains available.
- `approval_pending/processing/failed/returned/review/held-en.png`: status without invented processing date.
- `expired-fallback-en.png`: incompatible/expired candidate retains the existing experience; no live account data.
- `notifications-en/hi/te.png` and `notification-events-en/hi/te.png`: event-backed previews, no live notifications.
- `isolated-telugu.png`: actual dedicated candidate-mode screen with preserved real preference, no API mutation requests.
- `normal-worker-signin.png`: unchanged normal Worker sign-in screen, no candidate RPC call.

Other `stage-*` images show 360px threshold states; `boundary-*` images show 320px screens. The test also checked language/state combinations at 320px without horizontal overflow. Pictures capture viewport or individual content sections; content below a viewport remains scrollable.
