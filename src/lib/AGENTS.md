# Notification transport safety

- FCM receive/tap normalize through `fcmOffer.ts` with an absolute deadline; native Accept/retry checks that original deadline via AlertPresentationRules after refresh and before sending. Why: delayed taps and refreshes must never extend an offer.
- Accept/Reject use live offer-v2 (`try_accept_booking_v2`/`reject_booking_offer_v2` with own request id + integer `offer_generation`) via `offerV2.ts` / native `OfferV2.kt`; a tap whose deadline is older than the server's is refused as closed; with no readable generation they fall back to legacy `try_accept_booking`/`reject_booking_offer`; favorite-v1 status is parsed only by favoriteOfferStatus / OfferAcceptanceContract.favoriteDeadline, behind an OFF flag, with no legacy fallback when ON. Why: one server-hardened endpoint stays compatible with released builds and an invalid status must never create an actionable offer.

# Worker card and setup safety

- Service pricing reads only the live parameterless get_my_service_pricing (worker-service-pricing-v1, community slugs) via useServicePricing; no raw table fallback or profile creation. Examples use the server's current booking charges, configured prices are shown separately; estimates use the read-only hosted core's floor-fee rule on the whole total, excluding loyalty/tips. Why: estimates must never authorize earnings or invent prices.

- Late Start reads Admin's live `get_my_late_start_status` (open/refocus, no polling); countdown and native alarms (anchor = server `deadline_at` − deadline minutes) need `deadline_rule_version` >= 2; scheduled/unmeasurable bookings never fall back to acceptance, instant may; warnings need server enabled+penalty_enabled, deductions only from server history. Priority Score V2 reads only `get_my_priority_score` contract 2 via `priorityScoreV2.ts` (open/manual refresh); only `v2_active` makes performance_score official, otherwise a labelled preview, any failure keeps the existing card. Shared useWorkerPriority reads exact score/reason for Home, Profile and Ranking. Why: the Admin Panel is the only scoring and deadline authority; the app never calculates or deducts points.

- Named live-dispatch display uses `liveDispatchView.ts` only behind the OFF-by-default approval gate; legacy group estimates render Position updating. Why: scores and unverified contracts must never claim production order or authorize queue names.

- Active booking queries use an account-keyed, memory-only React Query cache; realtime rows are restricted to WORKER_BOOKING_COLUMNS and never authorize mutations. Why: instant display must not leak OTPs or another account's booking.
- Booking add-ons and Start OTP countdown use bookingCardDetails; the deadline shares server acceptance/assignment time with reminders and never blocks OTP. Why: reopening must not restart the timer or invent charges.
- Step tracking and activity-only setup are retired; retain notification/overlay/channel and battery checks plus all active-work guards. Why: OTP/server states, not physical movement, verify work.
- Native availability speech waits for engine initialization and settles stopped calls with a bounded completion timeout. Why: the Android dependency discards completion callbacks on stop.

- Next Booking accepts only an activation-gated privacy-safe contract; its verified-session server adapter is staged under docs independently of dispatch. Why: public ranking must never reuse phone/fallback identities or authorize booking actions.- Next Booking preview verification (`nextBookingDiagnostic.ts`) activates only on the id-preview host/localhost in a browser, never published/custom domains or native; the screen reads `worker-next-booking` only through `workerNextBooking.ts` (known fields copied, position only from server groups_ahead). Why: testing must not activate ranking for real workers or invent positions.
- Service slides use `serviceTraining.ts` with explicit task IDs and glass boolean; approved Dishwashing photos remain in `dishwashingTraining.ts`. Why: unbooked/unknown tasks must never get guessed training steps.

# Worker profile data

- Worker reads use explicit columns from `workerProfileColumns.ts`; updates go through `sanitizeWorkerUpdate`. Why: no unneeded secrets; survives Admin column locks. `SERVER_OWNED_WORKER_FIELDS` mirrors the staged guard in `docs/worker-profile-guard-2026-12-09/`; trust/money fields are server-only.

# Payout booking gate

- Shared family bank accounts: a provider duplicate-beneficiary flag (`review_required`) shows as Shared account verification, never locks editing in the staged backend, and never shows raw provider text; shared verification requests are own-session only and only Admin approves. Staged SQL in `docs/bank-beneficiary-fix-2026-12-08/`. Why: workers must be able to correct details without bypassing provider fraud controls.

- Bank display reads use `useBankDetails` with account-keyed, in-memory `get_my_bank_details` responses refreshed on mount/focus; Home, ON and offers have no bank gate. Why: status display and work access must be independent.

- Worker bank submission uses the deployed `submit_my_bank_details` exact parameter names through `bankSelfService.ts`; parser requires `success`/`outcome`, respects `can_edit`, and never calls Cashfree. Why: Admin owns validation, duplicate handling, throttling and verification.
- New signup uses bankOnboarding.ts + upiOnboarding.ts. Bank and UPI input stay in memory, bound to the OTP phone; empty details are allowed with Skip for now and a partial bank is rejected. UPI is sent only when Admin's `get_worker_payout_onboarding_config` permits collection, and "saved" is shown only on the explicit `save_my_payout_upi` confirmation; a failed confirmation retries that save alone from Payment Details. Why: registration success never proves a UPI save, and collection never enables UPI payouts.
- Payout mode, hold reason, successful/reserved counters, next payout and execution state come only from `get_my_payout_v2_status` with `instant_rail` `cashfree_imps` or `cashfree_neft`, rendered as-is in IST; PAYOUT_SUCCESS and BANK_REGISTERED invalidate payout/bank reads. Never use per-earning `expected_settlement_date_ist` (legacy 7 PM). Payout history, earnings and booking breakdown keep the deployed `get_my_payout_history`, `get_my_earnings`, `get_my_payout_v2_breakdown` names. Signup proceeds to working hours when bank setup is skipped. Why: Admin's final 10-instant/8 PM policy is the sole payout authority.
- Transfer method (NEFT/IMPS/UPI/RTGS/Cash) is shown only from server fields via `payoutTransferMethod.ts`; per payout, `transfer_method_source` decides (provider_confirmed = actual, requested = labelled requested, recorded_cash = Cash, null = nothing). Retry fields only refine non-final server codes (`effectiveStatusCode`). Why: the Admin backend alone decides routing and status; history never uses the current programme setting.
- Payout notification events use `payoutEvents.ts` / `PayoutEventRules.java`: one success category per payout, account-only daily/bank events, server timestamp expiry and attempt/state ordering. Backend localized text wins; JS only refreshes through `payoutRefresh`, never repeats native alerts. Why: offline delivery, old senders and recovery aliases must not produce stale or redundant alerts.
- Payout taps use the fixed protected `/earnings/payouts` route via `payoutTapPath`; native retains only validated, memory-only payout navigation until page/React readiness. Why: Admin's history tags must work on cold starts without trusting arbitrary payload URLs.

# Native update safety

- Update decisions use anonymous `get_app_update_decision` through `updateRuntime.ts`, fresh native builds, latest-request wins, bounded failures and short memory-only leases; store availability gates presentation only, never booking acceptance. Why: expired login, old responses and delayed store rollout must never strand workers.
- `criticalOperations.ts` protects accept-to-booking-read, bank submission and local OCR; only server booking/read/end signals release confirmed acceptance. Why: update prompts must not interrupt work or expose sensitive values.


# Moved from root

- Worker reachability rules (connection vs availability vs eligibility, proposed watchdog/dispatch rules) live as pure display-only functions in `src/lib/workerReachability.ts`; backend changes are specified in docs handoffs, never edited under `supabase/functions/` from this project. Why: saving a function file auto-deploys it to production.
- Worker Focus diagnostics rules live as pure functions in `src/lib/workerDiagnostics.ts`; events queue on the phone in `src/lib/diagnosticsSync.ts` and stay local until `DIAGNOSTICS_SERVER_SYNC_ENABLED` (web) and `ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED` (Android) are turned on after authenticated ingestion is verified with a real worker login; a sent batch is removed only when the receiver's reply counts a final answer for every event, and batches ride existing ACKs/heartbeats only. Why: an endpoint answering is not proof of ingestion, and diagnostics must never add polling or change availability.
- Mandatory-availability rules (what counts as a real slot, ON gating, setup redirect) live as pure functions in `src/lib/availabilityGate.ts`; the ON switch re-reads saved slots at tap time and placeholder values never count. Why: a worker must never go ON without real saved slots, and cached or junk data must not decide it.
- Worker reconnection reminder rules live as pure functions in `src/lib/reconnectReminder.ts` behind `RECONNECT_REMINDER_ENABLED`; only true foreground opens count, token problems go to admin follow-up, and nothing may change availability. Why: reminders must never alter dispatch and background wakes must not fake an app open.
- Notification health rules: `src/lib/pushHealth.ts`; phone/server token mismatch = unhealthy. Why: stale tokens silently miss alerts.
- Home display: `src/lib/homeSummary.ts`; cards read-only, hide failing parts. Why: no unconfirmed readiness/money.
- Availability spoken help: `src/lib/availabilityVoice.ts` + `useAvailabilityGuide` (native TTS → browser speech → English); tap-only, tap again stops, stops on leave/background. Why: never overlap, auto-play or touch slots/dispatch.
- Update safety: "may I interrupt" is decided only by `src/lib/workSafety.ts` (offer, active status, OTP routes, bookings not loaded = busy), shared by Play prompts and OTA; OTA rules in `src/lib/otaSafety.ts` + native `OtaRules.kt` (HTTPS allow-list, SHA-256/size, activate only when idle, failed versions never retried) behind `OTA_DELIVERY_ENABLED`. Why: updates must never cost a booking or OTP step.
- Payout card phase comes only from `payoutPhase.ts` (server payout mode + successful/reserved counters): the first N successful Cashfree IMPS payouts are instant for every worker; reserved slots are not successes and daily starts from the server mode. Why: the app never counts historical RazorpayX payouts or invents eligibility.
- Notification language: `src/lib/notificationLanguageSync.ts` sends the app language to `set_my_notification_language` on sign-in and on each change (session identity, deduped, fire-and-forget). Why: Admin sends payout FCM in workers.preferred_language; failures must never affect display or work.
- Payout statuses, recorded destinations and upcoming amount use `get_my_payout_info_v1`; paginated `get_my_payout_history` also supplies older items. V2 alone owns current readiness, programme counters and schedule; `payoutHoldDisplay` sanitizes technical reasons without changing holds. Why: compact replies must not truncate history and older summaries must not override current eligibility.
- Booking History and Payment Details read the same cached query through `usePayoutInfoV1` and `codedPayoutDisplay`; Booking History matches via `findPayoutForBooking` (recorded booking_ids first, else worker_payouts id only for payouts without a recorded list) and otherwise keeps the old status. Why: one call, one status vocabulary on every screen.

# Inactivity reminder

- Verified opens use `useVerifiedAppOpen` → additive original-time `record_verified_app_open_observed`, never receipt-time fallback; connectivity registration is account-scoped/serialized/abortable, with device-lease v2 OFF until coordinated Admin installation. Why: unknown opens and delayed or retired-device requests must not fabricate activity or delivery.
- Stay Connected display (10.0.08+): native capability ON, but each reminder needs the server verdict from `report_reconnect_reminder_event(device_received)` (`success` true + `suppress` false), is discarded if sent before the last native genuine open (MainActivity resume), and is re-decided on the main thread via `ReconnectReminderRules.decide` / TS `decideReminderDisplay`; only Admin-supported events are sent. Why: the backend switch stays the sole activation authority and late or outdated reminders must never cover bookings or OTP.

- Cancellation hints verify only through Admin authenticated immutable-event snapshot RPCs; own-list recovery is account-scoped and bounded. Null/error never implies reassignment; persist account/event presentation only after display. Why: active worker_id clearing must not erase or fabricate cancellation ownership.

# Offer observation transport
- Preserve original observation time/state and numeric dispatch generation through bounded account-scoped ACK/report retries; notification taps never become FCM receipts, and native/network evidence piggybacks on existing authenticated requests. Why: diagnostics cannot authorize responses, invent delivery or add polling; Admin owns final classification/backend corrections.

- Native/network diagnostic batches stay OFF until authenticated hosted ingestion is verified; existing canonical ACKs remain enabled. Why: a source snapshot or successful heartbeat alone cannot prove batch compatibility.

# Start-up loading

- First-screen display cache is only `startupCache.ts` (account-keyed worker id and profile without phone/blocking note, cleared by `clearAccountBrowserData`); booking rows are never stored on the phone and cached values never authorise an action. Why: instant Home must not leak another account's data or stale booking state.
- Home's live reads (worker id, active booking) use `requestTimeout.ts` (time limit, no query-layer retry, offline fast-fail) and surface `error` with a retry control; a failed read is never rendered as "no booking". Why: endless spinners and silent failures hide real bookings.
- `useActiveJob` listeners and its realtime channel are reference-counted per account+worker; add new booking events there, not in a second subscription. Why: Home and the app shell both mount the hook.
- Screens outside Home, sign-in, OTP verify, Start/End OTP, blocked and update load through `lazyPage`; secondary Home data waits on `useAfterFirstLoad`. Why: booking information is the first priority on slow phones.
- The Home training video mounts its player only after the worker taps Play. Why: opening Home must never download or buffer video.
- Home's identity + active booking come from one server read, `get_my_active_booking` (invoker rights, no input, `WORKER_BOOKING_COLUMNS` only) through `activeSnapshot.ts`'s strict parser; a missing function or any unexpected answer falls back to the direct reads, and only the first load may share an in-flight answer — every later refresh asks again. SQL, audit and rollback: `docs/startup-performance-phase2-2026-12-16/`. Why: one round trip on open without trusting a stale or malformed booking.
- Start-up/resume readers of the own worker id, own-row status and saved hours go through `ownWorker.ts` (account-keyed id, in-flight sharing under one second, nothing kept afterwards); tap-time checks for ON, Accept/Reject, cancellation and OTP keep their own server reads. Why: one request per question without ever acting on a shared answer.
- English is bundled; Hindi and Telugu load through `ensureWorkerLanguage` (wrapped `i18n.changeLanguage`, deep merge without overwrite) and `restoreWorkerLanguage` awaits the saved language before the first render; tests preload all languages in `src/test/setup.ts`. Why: smaller first load with English always available as fallback, offline included.
- Startup read lifetimes use `startupSession.ts`; Auth invalidates them before logout cleanup and on account changes. Why: late responses must not restore cleared account data.
- `useStartupRecovery` shares lifecycle listeners per account/query client and permits only a finite retry burst; reminder recovery never changes OTP cadence. Why: recover from stalls without polling or duplicate reads.
- Heartbeat resolves the own worker independently via bounded shared identity and pins sends to the initiating session. Why: profile loading must not block connectivity or attribute a heartbeat to another worker.


- Reminder v2 evidence keeps original observation/event/installation IDs in a bounded account queue, requires a server display verdict and always yields to booking/OTP; Admin installation contract is staged in docs/connectivity-corrections-2026-12-17. Why: Firebase acceptance, tapping and token timestamps cannot prove restored delivery.

- Bank verification is Admin-owned via bankVerification.ts; staged calls require explicit isolated configuration, while bank-verification-review boots only synthetic adapters without the normal app lifecycle. Review APKs remove network permission and production Firebase initialization in a temporary build copy. Why: financial review must never reach production or authorize work/payouts.
