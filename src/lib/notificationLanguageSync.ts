/**
 * Sends the worker's chosen app language (en/hi/te) to the backend via
 * `set_my_notification_language`, so Admin's Firebase payout notifications
 * arrive in that language. Worker identity comes from the session server-side.
 * Fire-and-forget: failures never affect language display, bookings or payouts.
 */
export const NOTIFICATION_LANGUAGES = ["en", "hi", "te"] as const;
export type NotificationLanguage = (typeof NOTIFICATION_LANGUAGES)[number];

export function toNotificationLanguage(value: unknown): NotificationLanguage {
  const code = typeof value === "string" ? value.slice(0, 2).toLowerCase() : "";
  return (NOTIFICATION_LANGUAGES as readonly string[]).includes(code) ? (code as NotificationLanguage) : "en";
}

export interface LanguageSyncDeps {
  getLanguage: () => string | undefined;
  onLanguageChanged: (cb: (lng: string) => void) => void;
  onSession: (cb: (userId: string | null) => void) => void;
  send: (lang: NotificationLanguage) => Promise<{ error: unknown }>;
  /** Optional memory of the last server-confirmed `${userId}:${lang}` so an unchanged language is not re-sent on every app open. */
  remembered?: { read: () => string | null; write: (key: string | null) => void };
}

export function createNotificationLanguageSync(deps: LanguageSyncDeps) {
  let userId: string | null = null;
  let lastSent: string | null = null; // `${userId}:${lang}` confirmed by server
  let inFlight: string | null = null;

  const sync = async () => {
    if (!userId) return;
    const lang = toNotificationLanguage(deps.getLanguage());
    const key = `${userId}:${lang}`;
    if (key === lastSent || key === inFlight) return;
    if (deps.remembered?.read() === key) { lastSent = key; return; }
    inFlight = key;
    try {
      const { error } = await deps.send(lang);
      if (!error) { lastSent = key; deps.remembered?.write(key); }
    } catch { /* retried on next sign-in or language change */ }
    finally {
      if (inFlight === key) inFlight = null;
    }
    // Language may have changed while the request was running.
    const now = userId ? `${userId}:${toNotificationLanguage(deps.getLanguage())}` : null;
    if (now && now !== lastSent && now !== key) void sync();
  };

  deps.onSession((id) => {
    userId = id;
    if (!id) { lastSent = null; deps.remembered?.write(null); }
    void sync();
  });
  deps.onLanguageChanged(() => { void sync(); });
  return { sync };
}

const REMEMBER_KEY = "notification_language_synced_v1";
const REMEMBER_MS = 24 * 60 * 60 * 1000;
let started = false;
export async function startNotificationLanguageSync() {
  if (started) return;
  started = true;
  const [{ default: i18n }, { supabase }] = await Promise.all([
    import("@/i18n/config"),
    import("@/integrations/supabase/client"),
  ]);
  createNotificationLanguageSync({
    getLanguage: () => i18n.language,
    onLanguageChanged: (cb) => { i18n.on("languageChanged", cb); },
    onSession: (cb) => {
      supabase.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT") {
          cb(session?.user?.id ?? null);
        }
      });
    },
    // Confirmed language is remembered for a day per account; logout clears it, a language change always sends.
    remembered: {
      read: () => {
        try {
          const raw = JSON.parse(localStorage.getItem(REMEMBER_KEY) ?? "null") as { key?: string; at?: number } | null;
          return raw && typeof raw.key === "string" && typeof raw.at === "number" && raw.at <= Date.now() && Date.now() - raw.at < REMEMBER_MS ? raw.key : null;
        } catch { return null; }
      },
      write: (key) => {
        try { if (key) localStorage.setItem(REMEMBER_KEY, JSON.stringify({ key, at: Date.now() })); else localStorage.removeItem(REMEMBER_KEY); } catch { /* ignore */ }
      },
    },
    send: async (lang) => {
      const { error } = await (supabase.rpc as any)("set_my_notification_language", { p_lang: lang });
      return { error };
    },
  });
}
