# Rollback — preparation only, NOT EXECUTED

- Live public Auth settings confirm `sms_provider=twilio`. Keep the existing Twilio service/configuration intact; no automatic backup code is in this candidate.
- Before activation capture the complete prior SMS hook ON/OFF/URI state, SMS provider and safe Auth limits. Record credentials in secure owner-controlled storage, never in this package. Public settings cannot show the prior hook URI/state.
- First rehearse rollback in an isolated project. A disabled candidate attached as the live hook would reject sends; OFF means uninstalled, not an endpoint that automatically hands back to Twilio.
- After separate activation approval, reverting means restoring the exact previous hook settings and original Twilio transport, not merely changing the `sms_provider` field while a custom hook remains enabled.
- Never rotate Auth signing keys, refresh tokens, IDs, credentials or delete/recreate users for rollback.
- Supabase keeps verification/expiry for in-flight codes; do not generate a replacement code in the hook. Unknown Message Now sends retain receipt state and are not resent through Twilio.
- Confirm a newly approved test-number login after rollback and a retained session/background refresh. No bookings, bank changes, beneficiaries or payouts as rollback tests.
