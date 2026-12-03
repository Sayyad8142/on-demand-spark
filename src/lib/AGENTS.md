# Notification transport safety

- FCM receive/tap normalize through `fcmOffer.ts` with an absolute deadline; native Accept/retry checks that original deadline via AlertPresentationRules after refresh and before sending. Why: delayed taps and refreshes must never extend an offer.
- Every web/native/overlay/deep-link Accept calls only `try_accept_booking` (offerAcceptanceContract); favorite-v1 status is parsed only by favoriteOfferStatus / OfferAcceptanceContract.favoriteDeadline, behind an OFF flag, with no legacy fallback when ON. Why: one server-hardened endpoint stays compatible with released builds and an invalid status must never create an actionable offer.

# Worker card and setup safety

- Service pricing reads only the live parameterless get_my_service_pricing (worker-service-pricing-v1, community slugs) via useServicePricing; no raw table fallback or profile creation. Examples use the server's current booking charges, configured prices are shown separately; estimates use the read-only hosted core's floor-fee rule on the whole total, excluding loyalty/tips. Why: estimates must never authorize earnings or invent prices.

- Late Start reads Admin's live `get_my_late_start_status` (open/refocus, no polling); countdown and native alarms (anchor = server `deadline_at` − deadline minutes) need `deadline_rule_version` >= 2; scheduled/unmeasurable bookings never fall back to acceptance, instant may; warnings need server enabled+penalty_enabled, deductions only from server history. Priority Score V2 reads only `get_my_priority_score` contract 2 via `priorityScoreV2.ts` (open/manual refresh); only `v2_active` makes performance_score official, otherwise a labelled preview, any failure keeps the existing card. Shared useWorkerPriority reads exact score/reason for Home, Profile and Ranking. Why: the Admin Panel is the only scoring and deadline authority; the app never calculates or deducts points.

- Named live-dispatch display uses `liveDispatchView.ts` only behind the OFF-by-default approval gate; legacy group estimates render Position updating. Why: scores and unverified contracts must never claim production order or authorize queue names.

- Active booking queries use an account-keyed, memory-only React Query cache; realtime rows are restricted to WORKER_BOOKING_COLUMNS and never authorize mutations. Why: instant display must not leak OTPs or another account's booking.
- Booking add-ons and Start OTP countdown use bookingCardDetails; the deadline shares server acceptance/assignment time with reminders and never blocks OTP. Why: reopening must not restart the timer or invent charges.
- Activity permission requests belong only to optional onboarding; movement monitoring checks permission without prompting. Battery continuation appears after an attempted settings return, never as a grant. Why: optional permissions must not trap or surprise workers.
- Native availability speech waits for engine initialization and settles stopped calls with a bounded completion timeout. Why: the Android dependency discards completion callbacks on stop.

- Next Booking accepts only an activation-gated privacy-safe contract; its verified-session server adapter is staged under docs independently of dispatch. Why: public ranking must never reuse phone/fallback identities or authorize booking actions.- Next Booking preview verification (`nextBookingDiagnostic.ts`) activates only on the id-preview host/localhost in a browser, never published/custom domains or native; the screen reads `worker-next-booking` only through `workerNextBooking.ts` (known fields copied, position only from server groups_ahead). Why: testing must not activate ranking for real workers or invent positions.
- Service slides use `serviceTraining.ts` with explicit task IDs and glass boolean; approved Dishwashing photos remain in `dishwashingTraining.ts`. Why: unbooked/unknown tasks must never get guessed training steps.

# Worker profile data

- Worker reads use explicit columns from `workerProfileColumns.ts`; updates go through `sanitizeWorkerUpdate`. Why: no unneeded secrets; survives Admin column locks.

# Payout booking gate

- Bank display reads use `useBankDetails` with account-keyed, in-memory `get_my_bank_details` responses refreshed on mount/focus; Home, ON and offers have no bank gate. Why: status display and work access must be independent.

- Worker bank submission uses the deployed `submit_my_bank_details` exact parameter names through `bankSelfService.ts`; parser requires `success`/`outcome`, respects `can_edit`, and never calls Cashfree. Why: Admin owns validation, duplicate handling, throttling and verification.
- New signup validation uses bankOnboarding.ts; payment values stay memory-only through OTP. UPI is saved only via `save_my_payout_details({p_upi_id})` in `payoutV2Status.ts` (contract regex) after registration, and counts as saved only when the returned status shows a masked UPI; bank fields never go through that unified RPC (it is reserved for UPI storage in this app). Why: never silently discard a method.
- Payout mode, hold reason, next payout and execution state come only from `get_my_payout_v2_status`, rendered as-is in IST; PAYOUT_SUCCESS invalidates payout/bank reads; refresh on open/focus and while Payment Details is open. Never use per-earning `expected_settlement_date_ist` (legacy 7 PM). Payout history, earnings and booking breakdown keep the deployed `get_my_payout_history`, `get_my_earnings`, `get_my_payout_v2_breakdown` names, not undocumented export aliases. Signup without a backend-confirmed bank or UPI save is routed to `/account-details?setup=required` and is not treated as complete. Why: Admin V2 is the sole payout authority.

# Native update safety

- Update decisions use anonymous `get_app_update_decision` through `updateRuntime.ts`, fresh native builds, latest-request wins, bounded failures and short memory-only leases; native store availability must confirm the required build. Why: expired login, old responses and delayed store rollout must never strand workers.
- `criticalOperations.ts` protects accept-to-booking-read, bank submission, UPI saving and local OCR; only server booking/read/end signals release confirmed acceptance. Why: update prompts must not interrupt work or expose sensitive values.


# Moved from root

- Worker reachability rules (connection vs availability vs eligibility, proposed watchdog/dispatch rules) live as pure display-only functions in `src/lib/workerReachability.ts`; backend changes are specified in docs handoffs, never edited under `supabase/functions/` from this project. Why: saving a function file auto-deploys it to production.
- Worker Focus diagnostics rules live as pure functions in `src/lib/workerDiagnostics.ts`; events queue on the phone in `src/lib/diagnosticsSync.ts` and stay local until `DIAGNOSTICS_SERVER_SYNC_ENABLED` is turned on after the staged receiver is approved. Why: diagnostics must never write to production or change availability before backend approval.
- Mandatory-availability rules (what counts as a real slot, ON gating, setup redirect) live as pure functions in `src/lib/availabilityGate.ts`; the ON switch re-reads saved slots at tap time and placeholder values never count. Why: a worker must never go ON without real saved slots, and cached or junk data must not decide it.
- Worker reconnection reminder rules live as pure functions in `src/lib/reconnectReminder.ts` behind `RECONNECT_REMINDER_ENABLED`; only true foreground opens count, token problems go to admin follow-up, and nothing may change availability. Why: reminders must never alter dispatch and background wakes must not fake an app open.
- Notification health rules: `src/lib/pushHealth.ts`; phone/server token mismatch = unhealthy. Why: stale tokens silently miss alerts.
- Home display: `src/lib/homeSummary.ts`; cards read-only, hide failing parts. Why: no unconfirmed readiness/money.
- Revised UPI-then-bank payout policy display lives in `src/lib/upiPayoutPolicy.ts` behind `UPI_POLICY_UI_ENABLED` (off) and renders only when Admin's `get_my_payout_summary` reports an enabled `upi_programme` (provider razorpayx) with server counts. Why: the live backend still runs Cashfree-only first-ten/8 PM; the app must never announce a policy the backend does not execute.
- Availability spoken help: `src/lib/availabilityVoice.ts` + `useAvailabilityGuide` (native TTS → browser speech → English); tap-only, tap again stops, stops on leave/background. Why: never overlap, auto-play or touch slots/dispatch.
- Update safety: "may I interrupt" is decided only by `src/lib/workSafety.ts` (offer, active status, OTP routes, bookings not loaded = busy), shared by Play prompts and OTA; OTA rules in `src/lib/otaSafety.ts` + native `OtaRules.kt` (HTTPS allow-list, SHA-256/size, activate only when idle, failed versions never retried) behind `OTA_DELIVERY_ENABLED`. Why: updates must never cost a booking or OTP step.
