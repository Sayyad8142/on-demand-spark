# BulkPe registration status — 30 December 2026 (activated)

Supersedes the earlier blocker list: Admin deployed the applicant-compatible `worker-bank-verification` service, `worker_rpd` storage and `register_worker_bulkpe`.

## Worker contract in use

- `POST worker-bank-verification` with the worker's own session: `current`, `create` (explicit consent text/version), `confirm` (own request id), `register` (request id + name, verified phone, services, community — no bank fields).
- The server decides `enabled` / `can_create` (activation control, encryption, credentials, wallet). The app shows Instant Bank Verification as unavailable whenever the server says so and keeps passbook scan and manual entry.
- States shown: not started, link created (awaiting payment), uncertain creation, window ended, verified (masked, awaiting confirmation), confirmed, failed.
- Registration completes only from a server-confirmed request; the server decrypts the verified bank and calls `register_worker_v2`. An already registered request is not submitted again.

## Known server limits (Admin-owned)

- One verification request per login, ever (`requests_actor_id_key`). After an expired, failed or uncertain request the worker cannot start another and must use passbook scan or manual entry.
- Status reads require the original verification session; a new OTP login cannot read or finish an earlier request.
- The provider link is a `upi://` link: it opens on a phone with a UPI app. On a computer the worker is told to continue on a phone or use the fallbacks.

## Not verified here

No chargeable verification, real payment, provider callback or production worker creation was run from the Worker project. Checks used isolated stand-in responses matching the deployed contract.
