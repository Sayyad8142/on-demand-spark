import { captureStartupScope } from "./startupSession";

/**
 * Small account-keyed display cache so the first screen can render before the
 * network answers. Display only: never use a value read here to authorise a
 * booking action, OTP, payout or account change. Booking rows are never stored.
 */
const PREFIX = "startup_cache_v1:";

type Entry<T> = { v: T; at: number };

function key(name: string, userId: string) { return `${PREFIX}${name}:${userId}`; }

export function readStartupCache<T>(name: string, userId: string | undefined | null, maxAgeMs: number, now = Date.now()): T | undefined {
  if (!userId) return undefined;
  try {
    const raw = localStorage.getItem(key(name, userId));
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as Entry<T>;
    if (!entry || typeof entry.at !== "number" || entry.at > now || now - entry.at > maxAgeMs) return undefined;
    return entry.v ?? undefined;
  } catch { return undefined; }
}

export function writeStartupCache<T>(name: string, userId: string | undefined | null, value: T | null | undefined, now = Date.now()): void {
  if (!userId || !captureStartupScope(userId).current()) return;
  try {
    if (value === null || value === undefined) localStorage.removeItem(key(name, userId));
    else localStorage.setItem(key(name, userId), JSON.stringify({ v: value, at: now } satisfies Entry<T>));
  } catch { /* storage full or unavailable: the app simply loads from the network */ }
}

/** Logout / account change: remove every account's cached display data. */
export function clearStartupCache(local: Pick<Storage, "length" | "key" | "removeItem"> = localStorage): void {
  try {
    const doomed: string[] = [];
    for (let i = 0; i < local.length; i++) { const k = local.key(i); if (k && k.startsWith(PREFIX)) doomed.push(k); }
    doomed.forEach((k) => local.removeItem(k));
  } catch { /* ignore */ }
}
