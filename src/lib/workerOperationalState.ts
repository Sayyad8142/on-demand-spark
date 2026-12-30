/**
 * Prepared adapter for Admin's WORKER-HANDOFF.md contract (30 December 2026).
 * Deliberately not imported by the application until the coordinated server
 * boundaries and operational-generation contract are installed and verified.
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
};
export type OperationalStateRead =
  | { kind: 'confirmed'; state: WorkerOperationalState }
  | { kind: 'unavailable'; reason: 'not_installed' | 'invalid_response' | 'read_failed' | 'session_changed' };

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
  return { contract_version: 1, status: v.status as Status, worker_id: v.worker_id as string | null, bank_requirement: 'required' };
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
        return state ? { kind: 'confirmed', state } : { kind: 'unavailable', reason: 'invalid_response' };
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
    const call = supabase.rpc as unknown as (name: string) => PromiseLike<{ data: unknown; error: { code?: string } | null }> & { abortSignal(signal: AbortSignal): PromiseLike<{ data: unknown; error: { code?: string } | null }> };
    return call(WORKER_OPERATIONAL_STATE_RPC).abortSignal(signal);
  },
});