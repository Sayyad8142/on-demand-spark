import publicConfig from "./worker-supabase-public.json";

export function getSupabaseUrl(): string {
  return import.meta.env.MODE === "test" ? "http://127.0.0.1:9" : publicConfig.url;
}

export function getSupabaseAnonKey(): string {
  return import.meta.env.MODE === "test" ? "offline-placeholder" : publicConfig.publishableKey;
}

/** Non-blocking connectivity check – call once at startup. Only runs when DEBUG_SUPABASE_CONNECTION is set. */
export function debugConnectionCheck(): void {
  if (!import.meta.env.VITE_DEBUG_SUPABASE_CONNECTION) return;
  fetch(`${getSupabaseUrl()}/rest/v1/`, {
    method: "HEAD",
    headers: { apikey: getSupabaseAnonKey() },
  })
    .then((r) => console.log(`✅ Supabase connection: ${r.ok ? "SUCCESS" : "FAILED"} (${r.status})`))
    .catch((e) => console.error("❌ Supabase connection: FAILED", e));
}
