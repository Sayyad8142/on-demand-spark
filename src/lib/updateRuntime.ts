import { getSupabaseUrl, getSupabaseAnonKey } from "@/config/env";
import { criticalOperationActive } from "@/lib/criticalOperations";
import { getWorkState } from "@/lib/workStateStore";
import { isActiveWorkStatus, isProtectedRoute, type WorkState } from "@/lib/workSafety";
import { parseUpdateAnswer, type UpdateAnswer } from "@/lib/updateDecision";
import type { InstalledVersion } from "@/lib/installedVersion";

export const UPDATE_CHECK_INTERVAL_MS = 60_000;
export const UPDATE_DECISION_MAX_AGE_MS = 90_000;
export const UPDATE_REQUEST_TIMEOUT_MS = 8_000;
export interface UpdateSnapshot {
  answer: UpdateAnswer;
  build: number;
  checkedAt: number;
  storeAvailable: boolean;
}
let snapshot: UpdateSnapshot | null = null;
export const setUpdateSnapshot = (value: UpdateSnapshot | null) => { snapshot = value; };

export function freshUpdateSnapshot(value: UpdateSnapshot | null, now: number) {
  return value && now >= value.checkedAt && now - value.checkedAt < UPDATE_DECISION_MAX_AGE_MS ? value : null;
}
/** Offers still display normally; only a NEW Accept is refused once critical work is over. */
export function mandatoryAcceptanceBlocked(work: WorkState = getWorkState(), now = Date.now()): boolean {
  const current = freshUpdateSnapshot(snapshot, now);
  return !!current && current.storeAvailable && current.answer.decision === "force"
    && current.answer.minBuild !== null && current.build < current.answer.minBuild
    && work.bookingLoaded && !isActiveWorkStatus(work.activeBookingStatus)
    && !isProtectedRoute(work.pathname) && !work.criticalOperation && !criticalOperationActive();
}

/** Public Admin RPC; use anonymous credentials deliberately so expired login cannot break signed-out checks. */
export async function readPublicUpdateDecision(platform: "android" | "ios", build: number, version?: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPDATE_REQUEST_TIMEOUT_MS);
  try {
    const key = getSupabaseAnonKey();
    const response = await fetch(`${getSupabaseUrl()}/rest/v1/rpc/get_app_update_decision`, {
      method: "POST", cache: "no-store", signal: controller.signal,
      headers: {
        apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json",
        // Supabase's supported metadata header preserves the existing RPC parameter contract.
        "x-client-info": `didi-now-worker/${version && /^\d+(\.\d+){1,3}$/.test(version) ? version : "unknown"} (${platform}; build=${build})`,
      },
      body: JSON.stringify({ _app: "worker", _platform: platform, _build: build }),
    });
    if (!response.ok) throw new Error("Update check unavailable");
    return await response.json();
  } finally { clearTimeout(timer); }
}

async function bounded<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Update check timed out")), UPDATE_REQUEST_TIMEOUT_MS);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}

/** Latest request wins, including OFF/error answers; late or old-policy replies never re-lock the app. */
export function createUpdateChecker(deps: {
  installed: () => Promise<InstalledVersion>;
  read: (platform: "android" | "ios", build: number, version?: string) => Promise<unknown>;
  available: (answer: UpdateAnswer) => Promise<boolean>;
  now?: () => number;
}) {
  let generation = 0;
  let latestPolicyAt = 0;
  const now = deps.now ?? Date.now;
  return {
    cancel: () => { generation++; },
    async check(): Promise<UpdateSnapshot | null | undefined> {
      const request = ++generation, startedAt = now();
      try {
        const installed = await bounded(deps.installed());
        if (request !== generation) return undefined;
        if (installed.source !== "native" || installed.build === null || (installed.platform !== "android" && installed.platform !== "ios")) return null;
        const answer = parseUpdateAnswer(await bounded(deps.read(installed.platform, installed.build, installed.version)), installed.platform, installed.build);
        if (request !== generation) return undefined;
        if (answer.updatedAt !== null && answer.updatedAt !== undefined) {
          if (answer.updatedAt < latestPolicyAt) return null;
          latestPolicyAt = answer.updatedAt;
        }
        const storeAvailable = answer.decision !== "force" || await bounded(deps.available(answer));
        if (request !== generation) return undefined;
        return freshUpdateSnapshot({ answer, build: installed.build, checkedAt: startedAt, storeAvailable }, now());
      } catch { return request === generation ? null : undefined; }
    },
  };
}