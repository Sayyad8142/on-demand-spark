import { createClient } from "https://esm.sh/@supabase/supabase-js@2.55.0";
import { verifyFirebaseToken, extractToken } from "../_shared/firebaseAuth.ts";
import { createGetMyFlatSizeHandler } from "./handler.ts";

const clean = (value?: string | null) => (value ?? "").trim();

Deno.serve(createGetMyFlatSizeHandler({
  extractToken,
  verify: verifyFirebaseToken,
  lookupOwnFlatSize: async (firebaseUid) => {
    // This client is constructed only after the handler verifies Firebase identity.
    const url = clean(Deno.env.get("EXTERNAL_SUPABASE_URL")) || clean(Deno.env.get("SUPABASE_URL"));
    const key = clean(Deno.env.get("EXTERNAL_SUPABASE_SERVICE_ROLE_KEY")) || clean(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    if (!url || !key) throw new Error("server_misconfigured");
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: profile, error: profileError } = await db.from("profiles")
      .select("id,flat_id").eq("firebase_uid", firebaseUid).maybeSingle();
    if (profileError) throw new Error("profile_lookup_failed");
    if (!profile?.flat_id) return null;

    const { data: flat, error: flatError } = await db.from("flats")
      .select("flat_size").eq("id", profile.flat_id).maybeSingle();
    if (flatError) throw new Error("flat_lookup_failed");
    return typeof flat?.flat_size === "string" && flat.flat_size.length > 0 ? flat.flat_size : null;
  },
}));
