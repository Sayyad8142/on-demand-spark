# Acceptance: UPI registration and temporary pending payouts

## Automated / local
- Exact frozen 37 originals, 19 additional, 8 closure and 5 capability examples remain unchanged.
- The Admin collection-only fixture allows local UPI review with no bank fields; invalid syntax and collection OFF prohibit review submission.
- UPI review clears entered values and explicitly says registration was not submitted. It does not create a beneficiary, upload a passbook or imply UPI verification.
- English/Hindi/Telugu display and speaker guidance match; speaker is tap-only and stops for booking events, background/navigation and contract state changes.
- Explicit temporary state shows pending guidance and Update Bank Details; no next-processing/countdown is shown.
- Paid/processing/failed/unknown/manual/reconciliation outcomes are never relabelled as this temporary hold.
- Exclusive server balances and completed-booking classifications remain unchanged.
- Independent Cashfree configuration needs no UPI authority; scanner, manual details and Skip for now remain.
- Network failure removes financial content and offers retry; normal Worker sign-in stays unchanged.

## Owner/device acceptance — NOT RUN
Use only fake passbook images and isolated test accounts. The final previous APK does not contain this new web payload; do not use it to certify these changes.
1. On an authorized staging release, register with UPI only after an explicit collection-authorized answer; confirm backend readback and pending approval without bank details.
2. Revoke collection permission before save; ensure a clear refusal, no silent success and no partial registration confusion.
3. Test fake Camera/Gallery images, deny permission, return from Settings, correct scanned fields manually, and confirm no upload without approved review/service.
4. Compare nonzero earned, held, processing and historical paid amounts to Admin records; confirm no success/failure/countdown is inferred from disabled execution.
5. Test accepted-bank Cashfree workers separately; confirm their existing eligibility, processing information and history are unaffected.
6. Listen in all three languages, tap again to stop, background/resume and navigate Back. Use the existing isolated native audio-focus harness, not Firebase or real booking alerts.
7. Check 320/360px phones, offline/retry, lease expiry, account switch, mixed history and immutable booking 3/10 classification.
8. Prove UPI-only workers can still accept/start/complete eligible staging bookings under the existing approval rules; do not change dispatch, scores, OTP or payout execution.
9. Production adoption, signing, publication and UPI payment activation each require separate approval. The 150/month provider allowance remains server-owned and unverified here.
