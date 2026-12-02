/**
 * Worker App native update decisions (Android and configured iOS).
 * The authority is the Admin Panel RPC `get_app_update_decision` (app=worker, platform=android).
 * This module only validates the server answer and applies local display rules
 * (defer during bookings, "Later" snooze). Never touches availability, bookings or notifications.
 */

/** Verified published package (Play listing returns 200; com.didinow.* return 404). */
export const WORKER_ANDROID_PACKAGE_ID = "app.didisnow.worker";
export const WORKER_PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${WORKER_ANDROID_PACKAGE_ID}`;

/** Snooze for "Later": until a newer build is published, or this long at most. */
export const SOFT_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

import { ACTIVE_WORK_STATUSES, workBlockReason } from "@/lib/workSafety";

/** Booking statuses during which mandatory blocking is deferred. */
export const ACTIVE_BOOKING_STATUSES = ACTIVE_WORK_STATUSES;

export type ServerDecision = "none" | "soft" | "force";

export interface UpdateAnswer {
  decision: ServerDecision;
  latestBuild: number | null;
  minBuild: number | null;
  latestVersion: string | null;
  storeUrl: string; // always the validated official listing
  platform?: "android" | "ios";
  updatedAt?: number | null;
  /** V1 force is emitted only after Admin confirms the published store version. */
  storeConfirmed?: boolean;
}

export interface SoftSnooze { build: number; until: number }

export type UpdateMode = "none" | "soft" | "force" | "force_deferred";

export function toBuild(v: unknown): number | null {
  const n = typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : v;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 2100000000 ? n : null;
}

/** Accepts the server store_url only when it is the official Play listing of this package. */
export function safeStoreUrl(raw: unknown): string {
  if (typeof raw !== "string") return WORKER_PLAY_STORE_URL;
  try {
    const u = new URL(raw);
    if (u.protocol === "https:" && u.hostname === "play.google.com" && !u.username && !u.password && !u.port && u.pathname === "/store/apps/details"
        && u.searchParams.get("id") === WORKER_ANDROID_PACKAGE_ID) return raw;
  } catch { /* fall through */ }
  return WORKER_PLAY_STORE_URL;
}

/**
 * Parses the RPC response. Malformed, unknown-target, wrong-app or unknown decisions → "none"
 * so a bad answer can never lock workers out.
 */
export function parseUpdateAnswer(raw: unknown, platform: "android" | "ios" = "android", installedBuild?: number): UpdateAnswer {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const okTarget = !Array.isArray(raw) && (r.app === undefined || r.app === "worker") && (r.platform === undefined || r.platform === platform)
    && (r.contract_version === undefined || r.contract_version === 1)
    && (installedBuild === undefined || r.installed_build === undefined || toBuild(r.installed_build) === installedBuild);
  const d = r.decision;
  let decision: ServerDecision = okTarget && (d === "soft" || d === "force") ? d : "none";
  const minBuild = toBuild(r.min_build);
  const latestBuild = toBuild(r.latest_build);
  // A force answer must name a real minimum build, otherwise ignore it.
  if (decision === "force" && (minBuild === null || (latestBuild !== null && latestBuild < minBuild))) decision = "none";
  const iosUrl = safeIosStoreUrl(r.store_url);
  if (platform === "ios" && !iosUrl) decision = "none";
  if (decision === "force" && platform === "android" && r.store_url !== undefined && safeStoreUrl(r.store_url) !== r.store_url) decision = "none";
  return {
    decision,
    minBuild,
    latestBuild,
    latestVersion: typeof r.latest_version === "string" ? r.latest_version : null,
    storeUrl: platform === "ios" ? iosUrl ?? "" : safeStoreUrl(r.store_url),
    platform,
    storeConfirmed: r.contract_version === 1 && decision === "force" && minBuild !== null && latestBuild !== null && latestBuild >= minBuild && typeof r.latest_version === "string" && r.latest_version.length > 0,
    updatedAt: typeof r.updated_at === "string" && Number.isFinite(Date.parse(r.updated_at)) ? Date.parse(r.updated_at) : null,
  };
}

export function hasActiveBooking(status: string | null | undefined): boolean {
  return !!status && (ACTIVE_BOOKING_STATUSES as readonly string[]).includes(status);
}

export function isSoftSnoozed(snooze: SoftSnooze | null, latestBuild: number | null, now: number): boolean {
  return !!snooze && (latestBuild === null || snooze.build >= latestBuild) && now < snooze.until;
}

export function decideUpdate(args: {
  answer: UpdateAnswer | null;
  installedBuild?: number;
  activeBookingStatus?: string | null;
  bookingAlertOpen?: boolean;
  /** False until the active-booking lookup finished; unknown counts as busy. Defaults to true for old callers. */
  bookingLoaded?: boolean;
  criticalOperation?: boolean;
  /** Current screen; Start/End OTP screens are never interrupted. */
  pathname?: string | null;
  snooze?: SoftSnooze | null;
  now: number;
}): UpdateMode {
  const { answer, activeBookingStatus, bookingAlertOpen = false, bookingLoaded = true, pathname = null, snooze = null, now } = args;
  if (!answer) return "none"; // offline / no answer yet: never block
  if (args.installedBuild !== undefined) {
    const required = answer.decision === "force" ? answer.minBuild : answer.latestBuild;
    if (required === null || args.installedBuild >= required) return "none";
  }
  const busy = workBlockReason({ bookingLoaded, activeBookingStatus, offerVisible: bookingAlertOpen, pathname, criticalOperation: args.criticalOperation }) !== null;
  if (answer.decision === "force") return busy ? "force_deferred" : "force";
  if (answer.decision === "soft" && !busy && !isSoftSnoozed(snooze, answer.latestBuild, now)) return "soft";
  return "none";
}

export function makeSnooze(latestBuild: number, now: number): SoftSnooze {
  return { build: latestBuild, until: now + SOFT_SNOOZE_MS };
}

/** Safety cap: an offer with no usable expiry stops counting as on-screen after this long. */
export const OFFER_ALERT_MAX_MS = 3 * 60 * 1000;

/**
 * True while a booking offer popup should be treated as on screen (optional update must stay hidden).
 * Uses the offer expiry when valid, otherwise a short cap from when it appeared. Display only.
 */
export function offerAlertActive(
  alert: { timeoutAt?: string | null } | null | undefined,
  shownAt: number | null,
  now: number,
): boolean {
  if (!alert) return false;
  const exp = alert.timeoutAt ? Date.parse(alert.timeoutAt) : NaN;
  const cap = (shownAt ?? now) + OFFER_ALERT_MAX_MS;
  return now < (Number.isFinite(exp) ? Math.min(exp, cap) : cap);
}

/** The configured worker iOS RPC supplies the official numeric Apple listing; never use Play on iOS. */
export function safeIosStoreUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === "apps.apple.com" && !u.username && !u.password && /(?:^|\/)id[1-9]\d*$/.test(u.pathname) ? u.href : null;
  } catch { return null; }
}
