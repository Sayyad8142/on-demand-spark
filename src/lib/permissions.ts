/**
 * Worker permission orchestration.
 *
 * Centralised helpers to check + request the booking and connectivity permissions:
 *   1. Notifications        (POST_NOTIFICATIONS / Notification API)
 *   2. Overlay              (SYSTEM_ALERT_WINDOW — Android only)
 *   3. Battery optimization (REQUEST_IGNORE_BATTERY_OPTIMIZATIONS — Android only)
 *
 * These power the in-app PermissionOnboarding screen so the user sees one
 * clear explanation flow instead of multiple surprise system dialogs.
 */

import { App as CapApp } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

interface OverlayPlugin {
  checkPermission(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<{ granted: boolean; opened?: boolean; manufacturer?: string }>;
  openOverlaySettings(): Promise<{ opened: boolean; manufacturer?: string }>;
}

let overlayPlugin: OverlayPlugin | null = null;
function getOverlayPlugin(): OverlayPlugin | null {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return null;
  if (!overlayPlugin) {
    try { overlayPlugin = registerPlugin<OverlayPlugin>("OverlayPlugin"); }
    catch (e) {
      console.error("[Permissions] Failed to registerPlugin('OverlayPlugin')", e);
      return null;
    }
  }
  return overlayPlugin;
}

// Internal helper — uses the SAME registerPlugin instance as requestOverlay()
// so we never mix bridge access patterns. Returns false on any failure.
async function checkOverlayGrantedNative(): Promise<boolean> {
  const p = getOverlayPlugin();
  if (!p) return false;
  try {
    const res = await p.checkPermission();
    return !!res?.granted;
  } catch (e) {
    console.error("[Permissions] OverlayPlugin.checkPermission failed", e);
    return false;
  }
}

export type PermissionId =
  | "notifications"
  | "overlay"
  | "battery";

export type PermissionStatus =
  | "granted"
  | "denied"
  | "missing"
  | "not_required"
  | "unknown";

export interface PermissionState {
  id: PermissionId;
  status: PermissionStatus;
  /** True if the OS exposes a way to (re-)request this permission. */
  canRequest: boolean;
}

export interface PermissionDebugEvent {
  permissionId: PermissionId;
  step: string;
  status: "started" | "success" | "fallback" | "failed";
  fallbackPath?: string;
  message?: string;
  error?: string;
  at: string;
}

let permissionDebugReporter: ((event: PermissionDebugEvent) => void) | null = null;

export function setPermissionDebugReporter(reporter: ((event: PermissionDebugEvent) => void) | null) {
  permissionDebugReporter = reporter;
}

function reportPermissionDebug(event: Omit<PermissionDebugEvent, "at">) {
  permissionDebugReporter?.({ ...event, at: new Date().toLocaleTimeString() });
}

interface BatteryPlugin {
  isIgnoring(): Promise<{ ignoring: boolean }>;
  request(): Promise<{ requested: boolean; opened?: boolean; manufacturer?: string }>;
}

let batteryPlugin: BatteryPlugin | null = null;
function getBatteryPlugin(): BatteryPlugin | null {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return null;
  if (!batteryPlugin) {
    try {
      batteryPlugin = registerPlugin<BatteryPlugin>("BatteryOptimization");
    } catch { return null; }
  }
  return batteryPlugin;
}

async function tryOpenAppSettingsFallback(reason: "overlay" | "battery" | "notifications"): Promise<boolean> {
  try {
    const appPlugin = CapApp as unknown as { openSettings?: () => Promise<void> };
    if (typeof appPlugin.openSettings !== "function") {
      console.warn(`[Permissions] App.openSettings unavailable for ${reason} fallback`);
      return false;
    }
    await appPlugin.openSettings();
    console.log(`[Permissions] ✅ App.openSettings() opened app settings as ${reason} fallback`);
    return true;
  } catch (error) {
    console.warn(`[Permissions] App.openSettings failed for ${reason} fallback`, error);
    return false;
  }
}

// ---------- Notifications ----------
export async function checkNotificationPermission(): Promise<PermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await PushNotifications.checkPermissions();
      return {
        id: "notifications",
        status: perm.receive === "granted" ? "granted"
              : perm.receive === "denied"  ? "denied"
              : "missing",
        canRequest: true,
      };
    } catch {
      return { id: "notifications", status: "unknown", canRequest: true };
    }
  }
  if (typeof Notification !== "undefined") {
    return {
      id: "notifications",
      status: Notification.permission === "granted" ? "granted"
            : Notification.permission === "denied"  ? "denied"
            : "missing",
      canRequest: Notification.permission !== "denied",
    };
  }
  return { id: "notifications", status: "not_required", canRequest: false };
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const current = await PushNotifications.checkPermissions();
      if (current.receive === "denied") return false;
      if (current.receive === "granted") {
        try { await PushNotifications.register(); } catch { /* noop */ }
        return true;
      }
      const perm = await PushNotifications.requestPermissions();
      if (perm.receive === "granted") {
        try { await PushNotifications.register(); } catch { /* noop */ }
        return true;
      }
      return false;
    } catch { return false; }
  }
  if (typeof Notification !== "undefined") {
    try {
      const res = await Notification.requestPermission();
      return res === "granted";
    } catch { return false; }
  }
  return false;
}

/** Opens this app's Android settings page so a worker can turn notifications back on. */
export async function openNotificationSettings(): Promise<boolean> {
  if (Capacitor.getPlatform() === "android") {
    try {
      const bridge = registerPlugin<{ openNotificationSettings(): Promise<{ opened: boolean }> }>("AuthBridge");
      return (await bridge.openNotificationSettings()).opened === true;
    } catch { /* Older APK: use the existing fallback. */ }
  }
  return tryOpenAppSettingsFallback("notifications");
}

// ---------- Overlay (Android only) ----------
export async function checkOverlayState(): Promise<PermissionState> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
    return { id: "overlay", status: "not_required", canRequest: false };
  }
  const granted = await checkOverlayGrantedNative();
  return {
    id: "overlay",
    status: granted ? "granted" : "missing",
    canRequest: true,
  };
}

export async function requestOverlay(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return true;
  console.log("[Permissions] 🟦 requestOverlay() invoked — opening Android Settings...");
  console.log("[OverlayPermission] settings_open_requested");
  reportPermissionDebug({ permissionId: "overlay", step: "requestPermission", status: "started", message: "[OverlayPermission] settings_open_requested" });
  const p = getOverlayPlugin();
  if (!p) {
    const msg = "[Permissions] OverlayPlugin not available (registerPlugin returned null)";
    console.error(msg);
    console.log("[OverlayPermission] settings_open_failed plugin_missing");
    reportPermissionDebug({ permissionId: "overlay", step: "plugin", status: "failed", error: msg });
    throw new Error(msg);
  }
  console.log("[Permissions] OverlayPlugin detected — invoking requestPermission()");
  // Native plugin tries 3 fallbacks (per-pkg → global → app details). If
  // requestPermission succeeds, settings opened — DO NOT throw, even though
  // the immediate `granted` value will be false (user hasn't toggled yet).
  try {
    const result = await p.requestPermission();
    console.log("[Permissions] ✅ OverlayPlugin.requestPermission resolved", result);
    if (result?.opened) {
      console.log("[OverlayPermission] settings_open_success path=native");
      reportPermissionDebug({ permissionId: "overlay", step: "requestPermission", status: "success", fallbackPath: "per-package/global/app-details native chain", message: "[OverlayPermission] settings_open_success" });
      return false;
    }
    if (result?.granted) {
      console.log("[OverlayPermission] permission_granted");
      reportPermissionDebug({ permissionId: "overlay", step: "checkPermission", status: "success", message: "[OverlayPermission] permission_granted (already)" });
      return true;
    }
  } catch (e) {
    console.warn("[Permissions] OverlayPlugin.requestPermission rejected — trying openOverlaySettings", e);
    reportPermissionDebug({ permissionId: "overlay", step: "requestPermission", status: "fallback", fallbackPath: "openOverlaySettings", error: e instanceof Error ? e.message : String(e) });
    try {
      const fallback = await p.openOverlaySettings();
      console.log("[Permissions] ✅ OverlayPlugin.openOverlaySettings resolved", fallback);
      if (fallback?.opened) {
        console.log("[OverlayPermission] settings_open_success path=openOverlaySettings");
        reportPermissionDebug({ permissionId: "overlay", step: "openOverlaySettings", status: "success", fallbackPath: "explicit native overlay settings", message: "[OverlayPermission] settings_open_success (fallback)" });
        return false;
      }
    } catch (e2) {
      console.warn("[Permissions] OverlayPlugin.openOverlaySettings also failed — falling back to app settings", e2);
      reportPermissionDebug({ permissionId: "overlay", step: "openOverlaySettings", status: "fallback", fallbackPath: "Capacitor App.openSettings", error: e2 instanceof Error ? e2.message : String(e2) });
      try {
        const opened = await tryOpenAppSettingsFallback("overlay");
        if (opened) {
          console.log("[OverlayPermission] settings_open_success path=appSettings");
          reportPermissionDebug({ permissionId: "overlay", step: "App.openSettings", status: "success", fallbackPath: "Android app settings", message: "[OverlayPermission] settings_open_success (App.openSettings)" });
          return false;
        }
        throw e2;
      } catch (e3) {
        console.error("[Permissions] ❌ All overlay setting paths failed", e3);
        console.log("[OverlayPermission] settings_open_failed all_paths_exhausted");
        reportPermissionDebug({ permissionId: "overlay", step: "all fallback paths", status: "failed", fallbackPath: "none left", error: e3 instanceof Error ? e3.message : String(e3) });
        throw e3;
      }
    }
  }
  await new Promise(r => setTimeout(r, 400));
  const finalGranted = await checkOverlayGrantedNative();
  console.log(finalGranted ? "[OverlayPermission] permission_granted" : "[OverlayPermission] permission_missing");
  return finalGranted;
}

// ---------- Battery optimization (Android only) ----------
export async function checkBatteryState(): Promise<PermissionState> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
    return { id: "battery", status: "not_required", canRequest: false };
  }
  const plugin = getBatteryPlugin();
  if (plugin) {
    try {
      const { ignoring } = await plugin.isIgnoring();
      return { id: "battery", status: ignoring ? "granted" : "missing", canRequest: true };
    } catch { /* fall through */ }
  }
  return { id: "battery", status: "unknown", canRequest: true };
}

export async function requestBatteryExemption(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return true;
  const plugin = getBatteryPlugin();
  if (!plugin) {
    const msg = "[Permissions] BatteryOptimization plugin not available — registerPlugin returned null";
    console.error(msg);
    reportPermissionDebug({ permissionId: "battery", step: "plugin", status: "failed", error: msg });
    throw new Error(msg);
  }
  try {
    console.log("[Permissions] 🟦 requestBatteryExemption() invoked — opening Android Settings...");
    console.log("[Permissions] BatteryOptimization plugin detected — invoking request()");
    reportPermissionDebug({ permissionId: "battery", step: "request", status: "started", message: "Opening Android battery settings" });
    const result = await plugin.request();
    console.log("[Permissions] ✅ BatteryOptimization.request resolved", result);
    if (result?.opened) {
      reportPermissionDebug({ permissionId: "battery", step: "request", status: "success", fallbackPath: "battery optimization native chain", message: "Battery settings screen opened" });
      return false;
    }
    // Settings opened — user must flip the toggle. Re-check after delay; do
    // NOT throw if still not ignoring (that's expected on first open).
    await new Promise(r => setTimeout(r, 400));
    const { ignoring } = await plugin.isIgnoring().catch(() => ({ ignoring: false }));
    console.log("[Permissions] Battery isIgnoring after request:", ignoring);
    reportPermissionDebug({ permissionId: "battery", step: "isIgnoring", status: ignoring ? "success" : "failed", message: ignoring ? "Battery optimization disabled" : "Battery optimization still enabled" });
    return ignoring;
  } catch (e) {
    console.warn("[Permissions] BatteryOptimization.request failed — falling back to app settings", e);
    reportPermissionDebug({ permissionId: "battery", step: "request", status: "fallback", fallbackPath: "Capacitor App.openSettings", error: e instanceof Error ? e.message : String(e) });
    try {
      const opened = await tryOpenAppSettingsFallback("battery");
      if (opened) {
        reportPermissionDebug({ permissionId: "battery", step: "App.openSettings", status: "success", fallbackPath: "Android app settings", message: "App settings opened as last resort" });
        return false;
      }
      throw e;
    } catch (e2) {
      console.error("[Permissions] ❌ requestBatteryExemption failed (no settings screen could be opened)", e2);
      reportPermissionDebug({ permissionId: "battery", step: "all fallback paths", status: "failed", fallbackPath: "none left", error: e2 instanceof Error ? e2.message : String(e2) });
      throw e2;
    }
  }
}

// ---------- Aggregate ----------
export async function checkAllPermissions(): Promise<PermissionState[]> {
  const [notif, overlay, battery] = await Promise.all([
    checkNotificationPermission(),
    checkOverlayState(),
    checkBatteryState(),
  ]);
  return [notif, overlay, battery];
}

export function hasOutstandingPermissions(states: PermissionState[]): boolean {
  return states.some(s => s.status === "missing" || s.status === "denied" || s.status === "unknown");
}

// ---------- Booking notification channel (Android) ----------
import { classifyChannel, type ChannelHealth } from "@/lib/setupGate";

interface ChannelPlugin {
  getBookingChannelStatus(): Promise<Record<string, unknown>>;
  openBookingChannelSettings(): Promise<{ opened: boolean }>;
}
let channelPlugin: ChannelPlugin | null = null;
function getChannelPlugin(): ChannelPlugin | null {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return null;
  if (!channelPlugin) {
    try { channelPlugin = registerPlugin<ChannelPlugin>("OverlayPlugin"); } catch { return null; }
  }
  return channelPlugin;
}

/** Reads the real booking_alerts channel state. "unknown" if the native build lacks the method. */
export async function checkBookingChannel(): Promise<ChannelHealth> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return "not_required";
  const p = getChannelPlugin();
  if (!p) return "unknown";
  try { return classifyChannel(await p.getBookingChannelStatus()); }
  catch { return "unknown"; }
}

export async function openBookingChannelSettings(): Promise<boolean> {
  const p = getChannelPlugin();
  if (!p) return openNotificationSettings();
  try { return !!(await p.openBookingChannelSettings())?.opened; }
  catch { return openNotificationSettings(); }
}
