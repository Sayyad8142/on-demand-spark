import { diagnosticHeartbeatBatch, settleHeartbeatBatch, DIAGNOSTICS_SERVER_SYNC_ENABLED } from "./diagnosticsSync";
/**
 * Worker heartbeat — calls the worker-heartbeat edge function.
 *
 * Triggered:
 *  - on app open (cold start with session)
 *  - on login
 *  - on foreground resume
 *  - every 30 minutes while app is open
 *
 * Sends full device context so admin can compute notification_health.
 */

import { Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";
import { loadInstalledVersion } from "@/lib/installedVersion";
import { boundedRead } from "@/lib/requestTimeout";
import { captureStartupScope } from "@/lib/startupSession";
import { heartbeatAppState } from "@/lib/heartbeatAppState";

// @ts-ignore - native bridge
const AuthBridge = window.Capacitor?.Plugins?.AuthBridge;

export interface AvailabilityObservation {
  is_available: boolean | null;
  is_busy: boolean | null;
  observed_at: string | null;
  source: "server_profile_cache";
}
export type HeartbeatReason = "open" | "login" | "foreground" | "interval" | "post_boot_verify";

let inFlight = false;

async function getNativeFcmToken(): Promise<string | null> {
  if (!Capacitor.isNativePlatform() || !AuthBridge) return null;
  try {
    const res = await AuthBridge.getPendingFCMToken?.();
    return res?.token ?? null;
  } catch {
    return null;
  }
}

async function getDeviceInfo() {
  const info: Record<string, unknown> = {
    platform: Capacitor.getPlatform(),
  };

  // Notification permission
  try {
    if (Capacitor.isNativePlatform()) {
      const { PushNotifications } = await import("@capacitor/push-notifications");
      const p = await PushNotifications.checkPermissions();
      info.notification_permission = p.receive === "granted" ? "granted"
        : p.receive === "denied" ? "denied"
        : "default";
    } else if (typeof Notification !== "undefined") {
      info.notification_permission = Notification.permission;
    } else {
      info.notification_permission = "unknown";
    }
  } catch {
    info.notification_permission = "unknown";
  }

  // Manufacturer / model / overlay / battery (native bridge if available)
  if (Capacitor.isNativePlatform() && AuthBridge?.getDeviceContext) {
    try {
      const ctx = await AuthBridge.getDeviceContext();
      if (ctx) {
        if (ctx.manufacturer) info.manufacturer = ctx.manufacturer;
        if (ctx.model) info.model = ctx.model;
        if (typeof ctx.sdk === "number") info.sdk = ctx.sdk;
        if (typeof ctx.battery_optimized === "boolean") info.battery_optimized = ctx.battery_optimized;
        if (typeof ctx.overlay_granted === "boolean") info.overlay_granted = ctx.overlay_granted;
      }
    } catch {/* optional */}
  }

  return info;
}

export async function sendWorkerHeartbeat(
  workerIdOrUserId: string | undefined | null,
  reason: HeartbeatReason,
  availability?: AvailabilityObservation,
  expectedUserId?: string,
): Promise<boolean> {
  if (!workerIdOrUserId) return false;
  if (inFlight) return false;
  inFlight = true;

  const scope = captureStartupScope(expectedUserId);
  try {
    return await boundedRead(async signal => {
    // No login → nothing to prove identity with; skip instead of sending an anonymous call.
    const { data: sess } = await supabase.auth.getSession();
    if (!sess?.session?.access_token || (expectedUserId && sess.session.user.id !== expectedUserId) || !scope.current() || signal.aborted) return false;

    const [fcmToken, deviceInfo, installed] = await Promise.all([
      getNativeFcmToken(),
      getDeviceInfo(),
      loadInstalledVersion(),
    ]);

    if (!scope.current() || signal.aborted) return false;
    // The login JWT is always sent (supabase-js). The live receiver still requires
    // worker_id and answers 400 without it, so we send the signed-in worker's OWN id
    // until the staged identity guard (docs/security-fixes-2026-11-11/update-system/03)
    // is deployed. Dropping it early made every web check-in fail.
    const diagnosticBatch = DIAGNOSTICS_SERVER_SYNC_ENABLED ? diagnosticHeartbeatBatch() : [];
    const body = {
        worker_id: workerIdOrUserId,
        fcm_token: fcmToken ?? undefined,
        app_state: heartbeatAppState(reason, typeof document === "undefined" || document.visibilityState !== "hidden"),
        heartbeat_reason: reason,
        ...(installed.source !== "unknown" ? { app_version: installed.version } : {}),
        build_number: installed.build ?? undefined,
        app_platform: installed.platform,
        version_source: installed.source,
        // Top-level aliases match the hosted contract; unknown never becomes denied.
        ...(deviceInfo.notification_permission === "granted" || deviceInfo.notification_permission === "denied" ? {
          notification_permission: deviceInfo.notification_permission,
          notification_permission_granted: deviceInfo.notification_permission === "granted",
        } : {}),
        device_info: { ...deviceInfo, ...(availability ? { availability_last_known: availability } : {}), ...(diagnosticBatch.length ? { diagnostic_observations: diagnosticBatch } : {}), observed_at: new Date().toISOString(), activity_source: reason,
          foreground_open_observed: ["open", "login", "foreground"].includes(reason) && document.visibilityState === "visible" },
    };
    let { data, error } = await supabase.functions.invoke("worker-heartbeat", { body, headers: { Authorization: `Bearer ${sess.session.access_token}` }, signal });
    // The receiver requires the worker's own login: on 401 refresh the login once and
    // retry once; if that fails the worker is asked to sign in by the normal auth flow.
    if (error && (error as { context?: { status?: number } })?.context?.status === 401) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (!scope.current() || signal.aborted) return false;
      if (refreshed?.session?.access_token && refreshed.session.user.id === sess.session.user.id) ({ data, error } = await supabase.functions.invoke("worker-heartbeat", { body, headers: { Authorization: `Bearer ${refreshed.session.access_token}` }, signal }));
    }

    if (!scope.current() || signal.aborted) return false;
    if (error) {
      console.warn(`💓 [heartbeat:${reason}] failed`, error.message);
      return false;
    }
    console.log(`💓 [heartbeat:${reason}] ok`);
    try { settleHeartbeatBatch(diagnosticBatch, data); } catch { /* diagnostics never affect the heartbeat */ }

    // If the edge function picked up a native token and persisted it, clear pending.
    if (fcmToken && (data as any)?.token_changed && AuthBridge?.clearPendingFCMToken) {
      try { await AuthBridge.clearPendingFCMToken(); } catch {/* ignore */}
    }
    return true;
    });
  } catch (e) {
    console.warn(`💓 [heartbeat:${reason}] threw`, e);
    return false;
  } finally {
    inFlight = false;
  }
}
