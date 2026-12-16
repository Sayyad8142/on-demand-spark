import { createClient } from "npm:@supabase/supabase-js@2";
import { authorizeAdminClient } from "../_shared/adminAuth.ts";
import { handleAdminTokenHealthRequest } from "./handler.ts";
import { loadAdminTokenHealth } from "./load.ts";

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const authorization = req.headers.get("Authorization") ?? "";

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: authorization ? { Authorization: authorization } : {} },
  });

  return await handleAdminTokenHealthRequest(req, {
    authorize: async () => {
      if (
        !authorization.startsWith("Bearer ") ||
        authorization.slice(7).trim().length === 0
      ) {
        return { ok: false, status: 401, error: "Unauthorized" };
      }
      return await authorizeAdminClient(userClient);
    },
    load: async (query) => {
      // The privileged client cannot exist until the caller's Admin role is verified.
      const serviceClient = createClient(
        supabaseUrl,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        {
          auth: { persistSession: false, autoRefreshToken: false },
        },
      );
      return await loadAdminTokenHealth(query, serviceClient);
    },
  });
});
