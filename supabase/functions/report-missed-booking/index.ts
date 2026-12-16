// Diagnostic-only endpoint; all identity and offer binding are verified server-side.
import { createClient } from "npm:@supabase/supabase-js@2";
import { authorizeWorkerClient } from "../_shared/workerAuth.ts";
import { createDiagnosticHandler } from "./handler.ts";

Deno.serve(createDiagnosticHandler({
  authorize: async (req) => {
    const authorization = req.headers.get("Authorization") ?? "";
    if (!/^Bearer \S+$/i.test(authorization.trim())) return { ok: false, status: 401, error: "Unauthorized" };
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    return authorizeWorkerClient(userClient, () => createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    }), "id");
  },
  resolveOffer: async (identity, body) => {
    let query = identity.serviceClient.from("booking_requests").select("id,booking_id")
      .eq("worker_id", identity.worker.id);
    if (body.booking_id) query = query.eq("booking_id", body.booking_id);
    if (body.booking_request_id) query = query.eq("id", body.booking_request_id);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error("offer_lookup_unavailable");
    return data ? { bookingId: data.booking_id, requestId: data.id } : null;
  },
  save: async (identity, body) => {
    const db = identity.serviceClient;
    if (body.booking_id) {
      const { data, error } = await db.from("worker_missed_booking_diagnostics").select("id")
        .eq("booking_id", body.booking_id).eq("worker_id", identity.worker.id)
        .gte("created_at", new Date(Date.now() - 10 * 60 * 1000).toISOString()).limit(1).maybeSingle();
      if (error) throw new Error("dedupe_unavailable");
      if (data) return { deduped: true };
    }
    const { data, error } = await db.from("worker_missed_booking_diagnostics")
      .insert({ ...body, worker_id: identity.worker.id, user_id: identity.userId })
      .select("id").single();
    if (error) throw new Error("diagnostic_save_failed");
    return { id: data.id };
  },
}));
