import { Capacitor } from '@capacitor/core';
import { getInstalledVersionSync } from "@/lib/installedVersion";
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '@/integrations/supabase/client';
import { evaluatePushHealth } from '@/lib/pushHealth';

// @ts-ignore - Capacitor bridge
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
    const result = await AuthBridge.getPendingFCMToken();
    return result?.token ?? null;
  } catch (error) {
    console.warn('⚠️ [PushToken] Failed to read pending native token:', error);
    return null;
  }
}

export async function clearPendingNativeFcmToken(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !AuthBridge) return;

  try {
    await AuthBridge.clearPendingFCMToken();
  } catch (error) {
    console.warn('⚠️ [PushToken] Failed to clear pending native token:', error);
  }
}

export async function waitForNativeFcmToken({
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
    console.warn(`⚠️ [PushToken] ${reason}: registration error received`, error);
  });

  try {
    if (registerIfNeeded) {
      console.log(`📲 [PushToken] ${reason}: calling PushNotifications.register()`);
      await PushNotifications.register();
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

export async function syncTokenToBackend(token: string, userId: string, reason: string): Promise<boolean> {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || user?.id !== userId || !token.trim()) return false;
    const now = new Date().toISOString();

    const { error: workerError, data: workerData } = await supabase
      .from('workers')
      .update({
        fcm_token: token,
        fcm_token_status: 'active',
        fcm_token_updated_at: now,
        last_fcm_token_refresh_at: now,
        fcm_token_platform: Capacitor.isNativePlatform() ? (window.Capacitor?.getPlatform?.() ?? 'android') : 'web',
        // A token sync does NOT prove delivery: never claim availability_state,
        // notification_health, no_ack_count or fail history here. Only real
        // device ACKs / server health checks may change those.
        ...(getInstalledVersionSync().source !== "unknown" ? { app_version: getInstalledVersionSync().version } : {}),
        updated_at: now,
      })
      .eq('user_id', userId)
      .select('id');

    if (workerError) {
      console.error(`❌ [PushToken] ${reason}: workers sync failed`, workerError);
      return false;
    }

    if (!workerData || workerData.length === 0) {
      console.warn(`⚠️ [PushToken] ${reason}: no worker row matched user_id=${userId}`);
      return false;
    }

    const { error: fallbackError } = await supabase.from('fcm_tokens').upsert(
      { user_id: userId, token, updated_at: now },
      { onConflict: 'user_id' }
    );

    if (fallbackError) {
      console.warn(`⚠️ [PushToken] ${reason}: fcm_tokens fallback sync failed`, fallbackError);
    }

    console.log(`✅ [PushToken] ${reason}: backend sync successful`);
    return true;
  } catch (error) {
    console.error(`❌ [PushToken] ${reason}: backend sync exception`, error);
    return false;
  }
}

/** The phone's current FCM token from Firebase; falls back to the pending copy. Never logged. */
export async function getCurrentNativeFcmToken(): Promise<string | null> {
  if (!Capacitor.isNativePlatform() || !AuthBridge) return null;
  try {
    if (typeof AuthBridge.getCurrentFCMToken === 'function') {
      const result = await AuthBridge.getCurrentFCMToken();
      if (result?.token) return result.token;
    }
  } catch {
    /* older build or Firebase not ready — fall back below */
  }
  return getPendingNativeFcmToken();
}

export async function getPushHealthSnapshot(userId: string, onPermission?: (granted: boolean) => void): Promise<PushHealthSnapshot> {
  const permissionGranted = await ensurePushPermission('health-check', { requestIfMissing: false });
  onPermission?.(permissionGranted);
  const localToken = await getCurrentNativeFcmToken();

  const { data: worker } = await supabase
    .from('workers')
    .select('fcm_token, fcm_token_status')
    .eq('user_id', userId)
    .maybeSingle();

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
  } catch (error: any) {
    console.error(`❌ [PushToken] ${reason}: repair exception`, error);
    return { success: false, error: error?.message || 'Unexpected push repair error', token: null };
  }
}