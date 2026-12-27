// Single source of truth for Supabase connection config
const DEFAULT_URL = "https://paywwbuqycovjopryele.supabase.co";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBheXd3YnVxeWNvdmpvcHJ5ZWxlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUxNjkyNjksImV4cCI6MjA3MDc0NTI2OX0.js1MaTBkjuGlaDfQjrZpZ9_G8Jy9ygNAB8KpNDiQg8o";

export function getSupabaseUrl(): string {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  // Explicit isolated bank staging may use a separate approved project; never fall back to production.
  if (import.meta.env.VITE_BANK_VERIFICATION_STAGING === "approved") {
    if (!envUrl || !/^https:\/\//.test(envUrl) || envUrl.includes("paywwbuqycovjopryele")) throw new Error("Isolated bank staging configuration required");
    return envUrl;
  }
  // Use env var only if it points to our project URL
  if (envUrl && envUrl.includes("paywwbuqycovjopryele")) {
    return envUrl;
  }
  return DEFAULT_URL;
}

export function getSupabaseAnonKey(): string {
  if (import.meta.env.VITE_BANK_VERIFICATION_STAGING === "approved") {
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
    if (!key) throw new Error("Isolated staging publishable key required");
    return key;
  }
  return (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) || ANON_KEY;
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
