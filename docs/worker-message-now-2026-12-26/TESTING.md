# Offline testing and isolation

## Worker repository

`bun run test src/test/security/workerMessageNow.test.ts src/lib/__tests__/otpLoginRevalidation.test.tsx --maxWorkers=2`

`bun run test --maxWorkers=2` runs the complete existing Worker regression suite. These are mocked/offline checks, not live SMS acceptance.

## Standalone preparation archive

The archive carries an isolated copy of the candidate, its 42-case security/transport suite and minimal test dependencies. `bun install`, then `bun run test` runs only fabricated signed events and fake provider responses. Do not add real credentials, a global fetch, Deno.serve or a production hook URL to the archive. Test numbers/password/token/signature material in fixtures are invented offline values, not real credentials.

The candidate has no production receipt adapter. Its in-memory test journal only proves interface behavior; actual durable claim/finish correctness and crash recovery remain a separate approved implementation and staging test gate.

The optional owner-run settings helper performs GET only and filters the response before printing. It requires a separately supplied local management read token; no token exists in this archive or was requested in chat. Do not share the raw Auth configuration response, as it can include secrets.

All real SMS, isolated deployment, production authentication changes and physical Android tests require separate owner approval.
