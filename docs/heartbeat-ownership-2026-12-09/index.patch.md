# worker-heartbeat — staged enforcement patch (NOT deployed)

Saving files under `supabase/functions/` deploys them, so this lives in docs.

## Change to `supabase/functions/worker-heartbeat/index.ts`
1. Copy `heartbeat_enforce.ts` next to `index.ts`.
2. `const MODE = parseMode(Deno.env.get('HEARTBEAT_ENFORCE'));` — the audit must run whenever MODE !== 'observe' (ignore `HEARTBEAT_AUDIT=off` then).
3. In `workerIdForUser`, use `ownWorkerId(uid, …)` so legacy rows (`workers.id = uid`) match.
4. Before any write: `const outcome = await finishAudit(); const d = decideHeartbeat(outcome, MODE, !!worker_id);`
   - `!d.writeHeartbeat` → return `{ error: d.reason }` with `d.status`; no update, no RPCs.
   - `if (fcm_token && d.acceptToken)` replaces `if (fcm_token)` around `repair_worker_push_health`.
5. Never log tokens; keep `shortId` in logs.

## Database (Admin, migration)
- `repair_worker_push_health(p_worker_id, p_new_token)`: EXECUTE for `service_role` only (revoke from anon/authenticated).
- Token ownership: when a token is assigned to a worker, clear the same token from any other worker row in the same transaction (one device = one worker).

## Rollout
1. Deploy with `HEARTBEAT_ENFORCE=observe`; read `[heartbeat-audit]` logs for a few days: expect `session_mismatch` ≈ 0.
2. Switch to `token` (blocks token takeover, heartbeat unaffected).
3. When `legacy_anon` / `no_auth_header` from current builds ≈ 0, switch to `full`.
Rollback: set `HEARTBEAT_ENFORCE=observe` (no redeploy).

App side: the Worker App already sends the login JWT plus its own worker_id (`src/lib/installedVersion.ts` rule), so `session_match` is the expected outcome.
