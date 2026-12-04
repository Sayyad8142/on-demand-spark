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
    inFlight = key;
    try {
      const { error } = await deps.send(lang);
      if (!error) lastSent = key;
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
    if (!id) lastSent = null;
    void sync();
  });
  deps.onLanguageChanged(() => { void sync(); });
  return { sync };
}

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
    send: async (lang) => {
      const { error } = await (supabase.rpc as any)("set_my_notification_language", { p_lang: lang });
      return { error };
    },
  });
}
