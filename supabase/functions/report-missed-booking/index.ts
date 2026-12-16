// Records a missed-booking diagnostic snapshot uploaded by the Worker App.
// Uses service_role internally to bypass RLS and validate worker_id server-side.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { authorizeWorkerClient } from "../_shared/workerAuth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const {
      worker_id: requestedWorkerId,
      user_id: requestedUserId,
      booking_id,
      booking_request_id,
      reason,
      app_state,
      notification_permission,
      overlay_granted,
      battery_optimized,
      fcm_token_status,
      fcm_token_present,
      is_online_toggle,
      network_online,
      last_heartbeat_at,
      last_notification_at,
      app_version,
      platform,
      manufacturer,
      model,
      sdk,
      extra,
    } = body ?? {};

    if (!reason || (!requestedWorkerId && !requestedUserId)) {
      return new Response(
        JSON.stringify({ error: "reason and worker_id or user_id are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ") || authorization.slice(7).trim().length === 0) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const resolved = await authorizeWorkerClient(
      userClient,
      () => createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      "id",
    );
    if (!resolved.ok) {
      return new Response(JSON.stringify({ error: resolved.error }), {
        status: resolved.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const supabase = resolved.serviceClient;
    const workerId = resolved.worker.id;
    const userId = resolved.userId;

    // Dedupe only within the verified worker's own diagnostics.
    if (booking_id) {
      const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { data: existing } = await supabase
        .from("worker_missed_booking_diagnostics")
        .select("id")
        .eq("booking_id", booking_id)
        .eq("worker_id", workerId)
        .gte("created_at", tenMinAgo)
        .limit(1)
        .maybeSingle();
      if (existing) {
        return new Response(JSON.stringify({ ok: true, deduped: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const { data, error } = await supabase
      .from("worker_missed_booking_diagnostics")
      .insert({
        worker_id: workerId,
        user_id: userId,
        booking_id: booking_id ?? null,
        booking_request_id: booking_request_id ?? null,
        reason: String(reason).slice(0, 200),
        app_state: app_state ?? null,
        notification_permission: notification_permission ?? null,
        overlay_granted: overlay_granted ?? null,
        battery_optimized: battery_optimized ?? null,
        fcm_token_status: fcm_token_status ?? null,
        fcm_token_present: fcm_token_present ?? null,
        is_online_toggle: is_online_toggle ?? null,
        network_online: network_online ?? null,
        last_heartbeat_at: last_heartbeat_at ?? null,
        last_notification_at: last_notification_at ?? null,
        app_version: app_version ?? null,
        platform: platform ?? null,
        manufacturer: manufacturer ?? null,
        model: model ?? null,
        sdk: typeof sdk === "number" ? sdk : null,
        extra: extra ?? {},
      })
      .select("id")
      .single();

    if (error) {
      console.error("[report-missed-booking] insert failed", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true, id: data.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[report-missed-booking] threw", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
