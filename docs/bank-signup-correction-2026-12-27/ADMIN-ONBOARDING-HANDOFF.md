# Secure signup bank verification — Admin handoff

Worker frontend correction continues 7b9751ec. Latest readable Admin source is 74c865eb; the reverse-penny-drop contract still matches 14726705. This document is a coordination handoff, not installed code or an invented API.

## Confirmed blocker

`worker-bank-verification` verifies the JWT with `auth.getUser`; `rpd_reserve` finds the worker only by `workers.user_id = actor::text`. Its five strict action schemas accept no onboarding identity or client worker ID. At registration Step 2 the phone OTP and `register_worker_v2` have not yet run. A fabricated/anonymous session is not a secure solution. Worker cannot modify the Admin project from this checkout.

## Required Admin-owned solution before real pre-registration verification

Supply a documented phone-verified onboarding capability bound server-side to that verified auth identity and a safely created/linked worker record or Admin-owned pending onboarding record. Define duplicate-phone handling, lifetime/recovery, registration finalization, consent/session ownership and bank application. It must not grant approval, online/booking access, bypass suspension or allow client-supplied worker identity. Preserve register_worker_v2 checks; no frontend insertion/relinking of workers, no anonymous RPD creation, no provider/beneficiary/payout calls from Worker.

Choose and approve either authenticated bank verification after normal registration (current supported contract), or an explicit revised onboarding contract. Do not reorder OTP or create worker records implicitly in the Worker frontend. Until supplied, real Step 2 opens an honest explanation with verification disabled and Verify Later available.

## Ready frontend

Shared signup screen presents separate UPI/scan/manual modes. Isolated mock review uses a synthetic account and existing five-action shape, consent UUID, pending/return/status, masked confirmation, approved summary, failure/unknown recovery and Verify Later. No real UPI links, payment, auth, financial calls or device registration occur. Raw account values are never reconstructed from masked verification details. Only applied backend results populate the approved summary; pending/confirmed/review outcomes do not claim saved details.
