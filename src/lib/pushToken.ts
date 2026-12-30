import { Capacitor } from '@capacitor/core';
import { getInstalledVersionSync } from "@/lib/installedVersion";
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '@/integrations/supabase/client';
import { evaluatePushHealth } from '@/lib/pushHealth';
import { captureStartupScope } from '@/lib/startupSession';
import { ownWorkerId } from '@/lib/ownWorker';
import { boundedRead } from '@/lib/requestTimeout';
import { DEVICE_REGISTRATION_V2_ENABLED, FCM_TOKEN_SYNCHRONIZED, nativeInstallationId } from '@/lib/connectivityRegistration';

const AuthBridge = window.Capacitor?.Plugins?.AuthBridge;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export interface PushHealthSnapshot {
  permissionGranted: boolean;
  localToken: string | null;
  backendToken: string | null;
  backendStatus: string | null;
  tokenExists: boolean;
  tokenSyncedToBackend: boolean;
  tokenHealthy: boolean;
  tokenMismatch: boolean;
  isHealthy: boolean;
}

export async function ensurePushPermission(reason: string, options?: { requestIfMissing?: boolean }): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      let permission = await PushNotifications.checkPermissions();
      console.log(`🔐 [PushToken] ${reason}: current permission =`, permission.receive);

      if (permission.receive !== 'granted' && options?.requestIfMissing === true) {
        console.log(`🔐 [PushToken] ${reason}: requesting notification permission...`);
        permission = await PushNotifications.requestPermissions();
        console.log(`🔐 [PushToken] ${reason}: permission result =`, permission.receive);
      }

      return permission.receive === 'granted';
    } catch (error) {
      console.warn(`⚠️ [PushToken] ${reason}: permission check failed`, error);
      throw new Error('Notification permission could not be checked');
    }
  }

  if (typeof Notification !== 'undefined') {
    if (Notification.permission !== 'granted' && options?.requestIfMissing === true) {
      const result = await Notification.requestPermission();
      return result === 'granted';
    }

    return Notification.permission === 'granted';
  }

  return true;
}

export async function getPendingNativeFcmToken(): Promise<string | null> {
  if (!Capacitor.isNativePlatform() || !AuthBridge) return null;

  try {
    const result = await boundedRead(() => AuthBridge.getPendingFCMToken()) as { token?: string };
    return result?.token ?? null;
  } catch (error) {
    console.warn('⚠️ [PushToken] Failed to read pending native token:', error);
    return null;
  }
}

export async function clearPendingNativeFcmToken(expectedToken?: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || !AuthBridge) return;

  try {
    await AuthBridge.clearPendingFCMToken({ expectedToken });
  } catch (error) {
    console.warn('⚠️ [PushToken] Failed to clear pending native token:', error);
  }
}

let registrationFlight: Promise<string | null> | null = null;
export function waitForNativeFcmToken(options: Parameters<typeof retrieveRegisteredToken>[0]): Promise<string | null> {
  if (registrationFlight) return registrationFlight;
  const flight = retrieveRegisteredToken(options).finally(() => { if (registrationFlight === flight) registrationFlight = null; });
  registrationFlight = flight;
  return flight;
}

async function retrieveRegisteredToken({
  reason,
  timeoutMs = 12000,
  pollMs = 500,
  registerIfNeeded = true,
}: {
  reason: string;
  timeoutMs?: number;
  pollMs?: number;
  registerIfNeeded?: boolean;
}): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;

  // Never let an old pending copy bypass a requested Firebase registration.
  const existingToken = registerIfNeeded ? null : await getPendingNativeFcmToken();
  if (existingToken) {
    console.log(`✅ [PushToken] ${reason}: found pending token immediately`);
    return existingToken;
  }

  let tokenFromEvent: string | null = null;
  let registrationError: unknown = null;
  const registrationHandle = await PushNotifications.addListener('registration', (token) => {
    tokenFromEvent = token.value;
    console.log(`✅ [PushToken] ${reason}: registration event received`);
  });
  const errorHandle = await PushNotifications.addListener('registrationError', (error) => {
    registrationError = error;
    console.warn(`⚠️ [PushToken] ${reason}: registration error received`);
  });

  try {
    if (registerIfNeeded) {
      console.log(`📲 [PushToken] ${reason}: calling PushNotifications.register()`);
      await boundedRead(() => PushNotifications.register(), undefined, timeoutMs);
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (tokenFromEvent) {
        return tokenFromEvent;
      }

      if (registrationError) return null;
      const pendingToken = registerIfNeeded ? null : await getPendingNativeFcmToken();
      if (pendingToken) {
        console.log(`✅ [PushToken] ${reason}: pending token found after register()`);
        return pendingToken;
      }

      await wait(pollMs);
    }

    if (registrationError) {
      console.warn(`⚠️ [PushToken] ${reason}: timed out after registration error`, registrationError);
    } else {
      console.warn(`⚠️ [PushToken] ${reason}: timed out waiting for token`);
    }

    return tokenFromEvent || (registerIfNeeded ? null : await getPendingNativeFcmToken());
  } finally {
    await registrationHandle.remove();
    await errorHandle.remove();
  }
}

// All callers (setup, repair, resume, rotation) share one serialized account writer.
const tokenFlights = new Map<string, Promise<boolean>>();
const tokenTails = new Map<string, Promise<unknown>>();
export function syncTokenToBackend(token: string, userId: string, reason: string): Promise<boolean> {
  const key = `${userId}|${token}`;
  const existing = tokenFlights.get(key);
  if (existing) return existing;
  // Capture BEFORE waiting behind another token, not after an account has changed.
  const scope = captureStartupScope(userId);
  const previous = tokenTails.get(userId) ?? Promise.resolve();
  const flight = previous.catch(() => {}).then(async () => {
    try {
      if (!scope.current() || !token.trim()) return false;
      const { data: { user }, error } = await boundedRead(() => supabase.auth.getUser(), scope.signal);
      if (error || user?.id !== userId || !scope.current()) return false;
      // Reject an old rotation callback after Firebase has already rotated again.
      const currentToken = await boundedRead(() => getCurrentNativeFcmToken(), scope.signal);
      if (!scope.current() || (currentToken && currentToken !== token)) return false;
      if (DEVICE_REGISTRATION_V2_ENABLED) {
        const installationId = await boundedRead(() => nativeInstallationId(), scope.signal);
        if (!scope.current() || !installationId) return false;
        const result = await boundedRead(signal => supabase.rpc('register_my_fcm_device' as never, {
          _installation_id: installationId, _token: token,
        } as never).abortSignal(signal), scope.signal);
        return scope.current() && !result.error && (result.data as { success?: boolean } | null)?.success === true;
      }
      // Compatibility path: compare-and-swap avoids overwriting a registration changed
      // while this request was pending. Cross-device lease fencing requires Admin v2.
      const workerId=await ownWorkerId(userId);
      if (!workerId || !scope.current()) return false;
      const read = await boundedRead(signal => supabase.from('workers')
        .select('id,fcm_token,fcm_token_status,fcm_token_updated_at').eq('id',workerId).eq('user_id', userId).abortSignal(signal).maybeSingle(), scope.signal);
      if (!scope.current() || read.error || !read.data || read.data.id!==workerId) return false;
      const baseline = read.data;
      if (baseline.fcm_token === token && baseline.fcm_token_status === 'active') return true;
      // getToken can return Firebase's cached, permanently retired token; do not revive it.
      if (baseline.fcm_token === token && baseline.fcm_token_status === 'invalid') return false;
      const now = new Date().toISOString();
      let write = supabase.from('workers').update({
        fcm_token: token, fcm_token_status: 'active', fcm_token_updated_at: now,
        last_fcm_token_refresh_at: now,
        fcm_token_platform: Capacitor.isNativePlatform() ? 'android' : 'web',
        ...(getInstalledVersionSync().source !== 'unknown' ? { app_version: getInstalledVersionSync().version } : {}),
        updated_at: now,
      }).eq('id',workerId).eq('user_id', userId);
      write = baseline.fcm_token === null ? write.is('fcm_token', null) : write.eq('fcm_token', baseline.fcm_token);
      write = baseline.fcm_token_updated_at === null ? write.is('fcm_token_updated_at', null) : write.eq('fcm_token_updated_at', baseline.fcm_token_updated_at);
      if (!scope.current()) return false;
      const saved = await boundedRead(signal => write.select('id').abortSignal(signal), scope.signal);
      if (!scope.current() || saved.error || saved.data?.length !== 1) return false;
      // Never repopulate a legacy account mapping after logout / a newer write.
      const check = await boundedRead(signal => supabase.from('workers').select('fcm_token')
        .eq('id',workerId).eq('user_id', userId).abortSignal(signal).maybeSingle(), scope.signal);
      if (!scope.current() || check.error || check.data?.fcm_token !== token) return false;
      await boundedRead(signal => supabase.from('fcm_tokens').upsert({ user_id: userId, token, updated_at: now }, { onConflict: 'user_id' }).abortSignal(signal), scope.signal);
      if (!scope.current()) return false;
      // Registration evidence only. Never claim delivery or connectivity restoration.
      window.dispatchEvent(new CustomEvent(FCM_TOKEN_SYNCHRONIZED, { detail: { userId, observedAt: now } }));
      if (Capacitor.isNativePlatform()) void AuthBridge?.recordFcmSynchronized?.().catch(() => {});
      return true;
    } catch { return false; }
  }).finally(() => { if (tokenFlights.get(key) === flight) tokenFlights.delete(key); if (tokenTails.get(userId) === flight) tokenTails.delete(userId); });
  tokenFlights.set(key, flight); tokenTails.set(userId, flight);
  return flight;
}

/** The phone's current FCM token from Firebase; falls back to the pending copy. Never logged. */
export async function getCurrentNativeFcmToken(): Promise<string | null> {
  if (!Capacitor.isNativePlatform() || !AuthBridge) return null;
  try {
    if (typeof AuthBridge.getCurrentFCMToken === 'function') {
      const result = await boundedRead(() => AuthBridge.getCurrentFCMToken()) as { token?: string };
      if (result?.token) return result.token;
    }
  } catch {
    // Firebase unavailable: never represent a cached token as current verification.
    return null;
  }
  // Only an older installed bridge lacks the direct Firebase method.
  return getPendingNativeFcmToken();
}

const healthFlights = new Map<string, { promise: Promise<PushHealthSnapshot>; listeners: Set<(granted: boolean) => void>; permission?: boolean; current:()=>boolean }>();
/** Share concurrent reads only, never cache readiness or skip a fresh OS check after Settings. */
export function getPushHealthSnapshot(userId: string, onPermission?: (granted: boolean) => void): Promise<PushHealthSnapshot> {
  const existing = healthFlights.get(userId);
  if (existing?.current()) {
    if (onPermission) { existing.listeners.add(onPermission); if (existing.permission !== undefined) onPermission(existing.permission); }
    return existing.promise;
  }
  const listeners = new Set<(granted: boolean) => void>();
  if (onPermission) listeners.add(onPermission);
  const scope=captureStartupScope(userId);
  const entry: { promise: Promise<PushHealthSnapshot>; listeners: typeof listeners; permission?: boolean; current:()=>boolean } = {
    listeners, current:scope.current, promise: Promise.resolve().then(() => readPushHealthSnapshot(userId, granted => {
      if (!scope.current()) return;
      entry.permission = granted; entry.listeners.forEach(listener => listener(granted));
    })).finally(() => { if (healthFlights.get(userId) === entry) healthFlights.delete(userId); }),
  };
  healthFlights.set(userId, entry);
  return entry.promise;
}
async function readPushHealthSnapshot(userId: string, onPermission?: (granted: boolean) => void): Promise<PushHealthSnapshot> {
  const scope=captureStartupScope(userId);
  const permissionGranted = await ensurePushPermission('health-check', { requestIfMissing: false });
  onPermission?.(permissionGranted);
  const localToken = await getCurrentNativeFcmToken();

  if (navigator.onLine === false) throw new Error("Notification registration status unavailable");
  const workerId=await ownWorkerId(userId);
  if (!workerId || !scope.current()) throw new Error('Notification registration status unavailable');
  const { data: worker, error } = await boundedRead(signal => supabase
    .from('workers').select('fcm_token, fcm_token_status').eq('id',workerId).eq('user_id', userId).abortSignal(signal).maybeSingle(),scope.signal);
  if (error || !worker || !scope.current()) throw new Error('Notification registration status unavailable');

  const backendToken = worker?.fcm_token ?? null;
  const backendStatus = worker?.fcm_token_status ?? null;
  const health = evaluatePushHealth({ permissionGranted, phoneToken: localToken, backendToken, backendStatus, requirePhoneToken: Capacitor.isNativePlatform() });
  if (health.tokenMismatch) {
    console.warn('⚠️ [PushToken] health-check: phone and server notification tokens differ');
  }

  return {
    permissionGranted,
    localToken,
    backendToken,
    backendStatus,
    ...health,
  };
}

export async function performPushRepair(userId: string, reason: string, options?: { requestPermission?: boolean }): Promise<{
  success: boolean;
  error: string | null;
  token: string | null;
}> {
  try {
    const permissionGranted = await ensurePushPermission(reason, { requestIfMissing: options?.requestPermission === true });
    if (!permissionGranted) {
      console.warn(`❌ [PushToken] ${reason}: notification permission denied`);
      return { success: false, error: 'Notification permission denied', token: null };
    }

    if (!Capacitor.isNativePlatform()) {
      return { success: false, error: 'Web push repair not implemented', token: null };
    }

    const token = await waitForNativeFcmToken({ reason, timeoutMs: 12000, pollMs: 500, registerIfNeeded: true });

    if (!token) {
      console.error(`❌ [PushToken] ${reason}: no token received after register()`);
      return { success: false, error: 'Could not get FCM token', token: null };
    }

    console.log(`🎯 [PushToken] ${reason}: token fetched (len=${token.length})`);

    const synced = await syncTokenToBackend(token, userId, reason);
    if (!synced) {
      return { success: false, error: 'Failed to sync token to backend', token };
    }

    const readback = await getPushHealthSnapshot(userId);
    if (!readback.isHealthy) return { success: false, error: 'Notification registration could not be verified', token };
    await clearPendingNativeFcmToken();
    return { success: true, error: null, token };
  } catch (error: unknown) {
    console.error(`❌ [PushToken] ${reason}: repair exception`, error);
    return { success: false, error: (error as { message?: string } | null)?.message || 'Unexpected push repair error', token: null };
  }
}