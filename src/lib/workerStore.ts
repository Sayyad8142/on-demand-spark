import { Capacitor, CapacitorHttp, registerPlugin } from "@capacitor/core";
import { WORKER_PLAY_STORE_URL, safeIosStoreUrl, type UpdateAnswer } from "@/lib/updateDecision";

const WorkerStore = registerPlugin<{ open(): Promise<{ destination: "play" | "browser" }>; availability(): Promise<{ availableBuild?: number }> }>("WorkerStore");
let opening: Promise<void> | null = null;

/** Native owns fallback; a bridge failure must not silently send Android to Chrome. */
export function openWorkerStore(storeUrl?: string): Promise<void> {
  if (opening) return opening;
  opening = (async () => {
    if (Capacitor.getPlatform() === "android") {
      await WorkerStore.open();
    } else {
      const url = Capacitor.getPlatform() === "ios" ? safeIosStoreUrl(storeUrl) : WORKER_PLAY_STORE_URL;
      if (!url) throw new Error("Worker App Store listing is not configured");
      const popup = window.open(url, "_blank", "noopener,noreferrer");
      // noopener windows can return null even when opened; never claim an update.
      void popup;
    }
  })().finally(() => { opening = null; });
  return opening;
}
/** Query only: never starts a Play update or guesses regional/rollout availability. */
export async function confirmWorkerStoreAvailability(answer: UpdateAnswer): Promise<boolean> {
  if (!answer.minBuild || !answer.latestBuild || answer.latestBuild < answer.minBuild) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const check = async () => {
      if (answer.platform === "android" && Capacitor.getPlatform() === "android") {
        const info = await WorkerStore.availability();
        return typeof info.availableBuild === "number" && info.availableBuild >= (answer.minBuild ?? Infinity);
      }
      if (answer.platform !== "ios" || Capacitor.getPlatform() !== "ios" || !safeIosStoreUrl(answer.storeUrl) || !answer.latestVersion) return false;
      const id = /id([1-9]\d*)$/.exec(new URL(answer.storeUrl).pathname)?.[1];
      if (!id) return false;
      const { App } = await import("@capacitor/app");
      const info = await App.getInfo();
      const response = await CapacitorHttp.get({ url: `https://itunes.apple.com/lookup?id=${id}`, connectTimeout: 5000, readTimeout: 5000 });
      const raw = typeof response.data === "string" ? JSON.parse(response.data) : response.data;
      const item = response.status === 200 && raw?.results?.[0];
      return !!item && item.bundleId === info.id && versionAtLeast(item.version, answer.latestVersion);
    };
    return await Promise.race([check(), new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 7000); })]);
  } catch (error) {
    // Older supported Android bridges have no availability method. Preserve the
    // existing Admin v1 published-version proof, never use this for Play/network errors.
    const unsupported = error && typeof error === "object" && ("code" in error && error.code === "UNIMPLEMENTED" || "message" in error && /not implemented|unimplemented/i.test(String(error.message)));
    return !!unsupported && answer.platform === "android" && answer.storeConfirmed === true;
  }
  finally { if (timer) clearTimeout(timer); }
}

export function versionAtLeast(actual: unknown, required: string): boolean {
  if (typeof actual !== "string" || !/^\d+(?:\.\d+){0,3}$/.test(actual) || !/^\d+(?:\.\d+){0,3}$/.test(required)) return false;
  const a = actual.split(".").map(Number), b = required.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return true;
}
