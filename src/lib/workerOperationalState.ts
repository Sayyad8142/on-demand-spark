/**
 * Installed Admin operational-state v1 reader (30 December 2026).
 * Advisory identity only: archive/action enforcement and fresh registration
 * remain separate Admin-owned contracts.
 * This read never grants booking access or establishes fresh OTP authentication.
 */
import { supabase } from '@/integrations/supabase/client';
import { assertOnline, boundedRead } from './requestTimeout';
import { assertStartupScope, captureStartupScope } from './startupSession';

export const WORKER_OPERATIONAL_STATE_RPC = 'get_my_worker_operational_state';
type Status = 'current' | 'fresh_registration_required' | 'reauthentication_required' | 'unavailable';
export type WorkerOperationalState = {
  contract_version: 1;
  status: Status;
  worker_id: string | null;
  bank_requirement: 'required';
  registration_restricted?: true;
};
export type OperationalStateRead =
  | { kind: 'confirmed'; state: WorkerOperationalState }
  | { kind: 'unavailable'; reason: 'not_installed' | 'invalid_response' | 'read_failed' | 'session_changed' };

// Display identity evidence only; scoped to the exact local account lifetime.
const confirmedIdentities = new Map<string, { id: string; token: string; at: number; current: () => boolean }>();
const observedSessions = new Map<string, string>();
/** Opaque token replacement only invalidates evidence; it never proves fresh OTP. */
export function observeOperationalSession(accountId: string | null, token: string | null): void {
  if (!accountId || !token) { confirmedIdentities.clear(); observedSessions.clear(); return; }
  if (observedSessions.get(accountId) !== token) confirmedIdentities.delete(accountId);
  observedSessions.set(accountId, token);
}
export function isConfirmedOperationalWorkerId(accountId: string, workerId: string): boolean {
  const known = confirmedIdentities.get(accountId);
  return !!known && known.id === workerId && known.token === observedSessions.get(accountId) && known.current() && Date.now() - known.at < 5 * 60_000;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Copy only the confirmed public fields; do not retain bank/phone/session data. */
export function parseWorkerOperationalState(value: unknown): WorkerOperationalState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.contract_version !== 1 || v.bank_requirement !== 'required') return null;
  if (typeof v.status !== 'string' || !['current', 'fresh_registration_required', 'reauthentication_required', 'unavailable'].includes(v.status)) return null;
  if (v.status === 'current') {
    if (typeof v.worker_id !== 'string' || !UUID.test(v.worker_id)) return null;
  } else if (v.worker_id !== null) return null;
  if (v.registration_restricted !== undefined && typeof v.registration_restricted !== 'boolean') return null;
  if (v.registration_restricted === true && v.status !== 'reauthentication_required') return null;
  return { ...(v.registration_restricted === true ? { registration_restricted: true as const } : {}), contract_version: 1, status: v.status as Status, worker_id: v.worker_id as string | null, bank_requirement: 'required' };
}

type SessionIdentity = { user: { id: string }; access_token: string };
type Dependencies = {
  session: () => Promise<SessionIdentity | null>;
  call: (signal: AbortSignal) => PromiseLike<{ data: unknown; error: { code?: string } | null }>;
};

/** In-flight sharing only. No persisted cache, background timers or automatic retries. */
export function createOperationalStateReader(deps: Dependencies) {
  const running = new Map<string, { token: string; request: Promise<OperationalStateRead> }>();
  return async (accountId: string): Promise<OperationalStateRead> => {
    const scope = captureStartupScope(accountId);
    let initiating: SessionIdentity | null;
    try {
      assertOnline(); assertStartupScope(scope);
      initiating = await boundedRead(() => deps.session(), scope.signal);
      assertStartupScope(scope);
      if (!initiating || initiating.user.id !== accountId || !initiating.access_token) return { kind: 'unavailable', reason: 'session_changed' };
    } catch { return { kind: 'unavailable', reason: 'read_failed' }; }
    observeOperationalSession(accountId, initiating.access_token);
    const existing = running.get(accountId);
    if (existing?.token === initiating.access_token) return existing.request;
    const token = initiating.access_token;
    const request = (async (): Promise<OperationalStateRead> => {
      try {
        const result = await boundedRead(deps.call, scope.signal);
        assertStartupScope(scope);
        const current = await boundedRead(() => deps.session(), scope.signal);
        assertStartupScope(scope);
        // A refresh/account switch is not evidence of a fresh OTP session. The
        // server must enforce immutable Auth session creation, not JWT iat.
        if (current?.user.id !== accountId || current.access_token !== token) return { kind: 'unavailable', reason: 'session_changed' };
        if (result?.error) return { kind: 'unavailable', reason: ['PGRST202', '42883'].includes(result.error.code ?? '') ? 'not_installed' : 'read_failed' };
        const state = parseWorkerOperationalState(result?.data);
        if (!state) return { kind: 'unavailable', reason: 'invalid_response' };
        if (state.status === 'current') confirmedIdentities.set(accountId, { id: state.worker_id!, token, at: Date.now(), current: scope.current });
        else if (state.status !== 'unavailable') confirmedIdentities.delete(accountId);
        return { kind: 'confirmed', state };
      } catch { return { kind: 'unavailable', reason: 'read_failed' }; }
    })();
    const entry = { token, request };
    running.set(accountId, entry);
    void request.finally(() => { if (running.get(accountId) === entry) running.delete(accountId); });
    return request;
  };
}

export const readWorkerOperationalState = createOperationalStateReader({
  session: async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },
  call: signal => {
    // The Admin-owned additive contract is not in generated database types yet.
    const call = supabase.rpc.bind(supabase) as unknown as (name: string) => PromiseLike<{ data: unknown; error: { code?: string } | null }> & { abortSignal(signal: AbortSignal): PromiseLike<{ data: unknown; error: { code?: string } | null }> };
    return call(WORKER_OPERATIONAL_STATE_RPC).abortSignal(signal);
  },
});
/** Exact own operational id, never a phone/auth-id fallback or cached archive. */
export async function readCurrentOperationalWorkerId(accountId: string, read = readWorkerOperationalState): Promise<string | null> {
  const answer = await read(accountId);
  if (answer.kind !== 'confirmed' || answer.state.status === 'unavailable') throw new Error('Operational identity unavailable');
  if (answer.state.status === 'reauthentication_required') throw new Error('Worker reauthentication required');
  return answer.state.worker_id;
}

/** Completion is not current identity until the installed reader confirms it. */
export async function refreshOperationalStateAfterRegistration(
  accountId: string,
  cache: { setQueryData: (key: readonly unknown[], state: WorkerOperationalState) => unknown },
  read = readWorkerOperationalState,
): Promise<void> {
  const answer = await read(accountId);
  if (answer.kind !== 'confirmed' || answer.state.status !== 'current') throw new Error('Operational registration unavailable');
  cache.setQueryData(['worker-operational-state', accountId], answer.state);
}
