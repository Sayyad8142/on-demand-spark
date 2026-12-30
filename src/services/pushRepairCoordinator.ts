import { ownWorkerId } from "@/lib/ownWorker";
import { getPushHealthSnapshot, performPushRepair } from '@/lib/pushToken';
import { supabase } from '@/integrations/supabase/client';
import { captureStartupScope } from '@/lib/startupSession';
import { boundedRead } from '@/lib/requestTimeout';

async function recordRepairFailure(userId: string) {
  try {
    const workerId = await ownWorkerId(userId, { fresh: true });
    if (!workerId) return;
    const { data } = await supabase
      .from('workers')
      .select('notification_repair_failures')
      .eq("id", workerId).eq("user_id", userId)
      .maybeSingle();
    if (!data) return;
    const next = (data.notification_repair_failures ?? 0) + 1;
    await supabase
      .from('workers')
      .update({ notification_repair_failures: next })
      .eq("id", workerId).eq("user_id", userId);
    console.warn(`📈 [PushRepair] notification_repair_failures incremented to ${next}`);
  } catch (e) {
    console.warn('[PushRepair] failed to record repair failure', e);
  }
}

export type PushRepairPhase = 'idle' | 'checking' | 'preparing' | 'success' | 'failed';

export interface PushRepairStatus {
  userId: string | null;
  phase: PushRepairPhase;
  attempt: number;
  maxAttempts: number;
  lastError: string | null;
  source: string | null;
  manualRequired: boolean;
  updatedAt: number;
}

const RETRY_DELAYS_MS = [0, 2000, 5000, 10000];
const STATUS_EVENT = 'push-repair-status';

let currentStatus: PushRepairStatus = {
  userId: null,
  phase: 'idle',
  attempt: 0,
  maxAttempts: RETRY_DELAYS_MS.length,
  lastError: null,
  source: null,
  manualRequired: false,
  updatedAt: Date.now(),
};

const activeRepairs = new Map<string, Promise<boolean>>();
let activeAccount: string | null = null;
let accountGeneration = 0;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function emitStatus(userId: string, generation: number, patch: Partial<PushRepairStatus>) {
  if (activeAccount !== userId || accountGeneration !== generation) return;
  currentStatus = { ...currentStatus, ...patch, userId, updatedAt: Date.now() };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<PushRepairStatus>(STATUS_EVENT, { detail: currentStatus }));
  }
}

function isNonRetriableError(error: string | null) {
  return error === 'Notification permission denied' || error === 'Web push repair not implemented';
}

export function getPushRepairStatus() {
  return currentStatus;
}

export function subscribePushRepairStatus(listener: (status: PushRepairStatus) => void) {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event) => listener((event as CustomEvent<PushRepairStatus>).detail);
  window.addEventListener(STATUS_EVENT, handler as EventListener);
  listener(currentStatus);
  return () => window.removeEventListener(STATUS_EVENT, handler as EventListener);
}

export async function triggerAutomaticPushRepair(
  userId: string | undefined,
  source: string,
  retryDelaysMs = RETRY_DELAYS_MS,
  options?: { requestPermission?: boolean },
) {
  if (!userId) return false;
  if (activeAccount !== userId) {
    activeAccount = userId;
    accountGeneration += 1; // invalidate delayed work/status from the previous account
  }
  const generation = accountGeneration;
  const scope = captureStartupScope(userId);
  const isCurrent = () => scope.current() && activeAccount === userId && accountGeneration === generation;
  const existing = activeRepairs.get(userId);
  if (existing) {
    console.log(`♻️ [PushRepair] ${source}: repair already in progress for this account`);
    return existing;
  }

  const repairPromise = (async () => {
    console.log(`🚀 [PushRepair] ${source}: auto repair started`);
    emitStatus(userId, generation, {
      phase: 'checking', attempt: 0, maxAttempts: retryDelaysMs.length,
      lastError: null, source, manualRequired: false,
    });

    try {
      const health = await boundedRead(() => getPushHealthSnapshot(userId), scope.signal);
      if (!isCurrent()) return false;
      console.log(`🩺 [PushRepair] ${source}: health perm=${health.permissionGranted} token=${health.tokenExists} synced=${health.tokenSyncedToBackend} healthy=${health.tokenHealthy}`);

      if (health.isHealthy) {
        emitStatus(userId, generation, {
          phase: 'success', attempt: 0, maxAttempts: retryDelaysMs.length,
          lastError: null, source, manualRequired: false,
        });
        return true;
      }

      let lastError: string | null = null;
      for (let index = 0; index < retryDelaysMs.length; index += 1) {
        const delayMs = retryDelaysMs[index];
        const attempt = index + 1;
        if (delayMs > 0) await wait(delayMs);
        if (!isCurrent()) return false;

        emitStatus(userId, generation, {
          phase: 'preparing', attempt, maxAttempts: retryDelaysMs.length,
          lastError: null, source, manualRequired: false,
        });
        const result = await boundedRead(() => performPushRepair(userId, `${source}-attempt-${attempt}`, {
          requestPermission: options?.requestPermission === true,
        }), scope.signal, 18_000);
        if (!isCurrent()) return false;

        if (result.success) {
          emitStatus(userId, generation, {
            phase: 'success', attempt, maxAttempts: retryDelaysMs.length,
            lastError: null, source, manualRequired: false,
          });
          return true;
        }
        lastError = result.error;
        console.warn(`⚠️ [PushRepair] ${source}: attempt ${attempt} failed`, lastError);
        if (isNonRetriableError(lastError)) break;
      }

      if (!isCurrent()) return false;
      await recordRepairFailure(userId);
      emitStatus(userId, generation, {
        phase: 'failed', attempt: retryDelaysMs.length, maxAttempts: retryDelaysMs.length,
        lastError: lastError ?? 'Automatic push repair failed', source, manualRequired: true,
      });
      return false;
    } catch (error: unknown) {
      if (!isCurrent()) return false;
      const message = error instanceof Error ? error.message : 'Unexpected automatic push repair error';
      console.error(`❌ [PushRepair] ${source}: unexpected failure`, error);
      await recordRepairFailure(userId);
      if (isCurrent()) emitStatus(userId, generation, {
        phase: 'failed', attempt: retryDelaysMs.length, maxAttempts: retryDelaysMs.length,
        lastError: message, source, manualRequired: true,
      });
      return false;
    } finally {
      if (activeRepairs.get(userId) === repairPromise) activeRepairs.delete(userId);
    }
  })();

  activeRepairs.set(userId, repairPromise);
  return repairPromise;
}

export async function triggerManualPushRepair(userId: string | undefined, source = 'manual-refresh') {
  return triggerAutomaticPushRepair(userId, source, RETRY_DELAYS_MS, { requestPermission: true });
}
