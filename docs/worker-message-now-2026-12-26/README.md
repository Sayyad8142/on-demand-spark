# Worker-only Message Now SMS preparation

Status: OFF, OFFLINE-TESTED CANDIDATE. NOT DEPLOYABLE OR ACTIVATED.

The User migration is completely held. No User App or Admin Panel source is changed.

`candidate/hook.ts` accepts only authentic signed Supabase SMS events, all affirmative approval gates and explicitly approved test numbers. The official `standardwebhooks@1.0.0` library is injected through `signature.ts`; Supabase generates/verifies the six-digit code and keeps session authority. `messageNow.ts` uses the documented caller-supplied SMS mode (`type=SMS`, `messageType=OTP`) and never calls VerifyNow validation or generates an OTP. Leading zeroes and the exact approved template text survive unchanged.

There is no Deno.serve, live function folder, deployment configuration, real credential or default global fetch. Tests inject only fabricated provider responses. Durable production receipts and deployment wiring are deliberately absent until account, pricing, DLT and shared-project scope are confirmed. In-memory receipts are test fixtures only, never a production deduplication solution.

Caller supplies atomic durable claim/finish by signed `webhook-id` before sending. Confirmed accepted retries return empty success without another send; pending, unknown and rejected receipts do not send again. Storage errors fail closed. Provider API acceptance is not proof of handset delivery or completed authentication. No automatic fallback/retry.

`candidate/OFF.json` is an explicit inert configuration. The 5-second HTTP hook window needs staging measurements; current candidate uses up to 1.2s token and 2s send limits, and receipt work must fit the remaining time. This must be proven before deployment, not assumed from mocks. Message Now responses are conservatively checked; exact account behavior still needs compatibility confirmation.

Read `REPORT.md`, `PHONE-AND-SMS-APPROVAL.md` and `ROLLBACK.md` before any owner-approved next step. The only application-side change is additional tests; all existing Worker application/native/function code is preserved.
