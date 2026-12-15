import { gateDispatch } from "../_shared/dispatch-caller-auth.ts";
// Worker Health Watchdog
// Runs every 2 minutes via pg_cron. Its ONLY job is to auto-offline workers
// whose device is provably unreachable, and to restore workers who were
// system-offlined once they come back online (fresh heartbeat + valid token).
//
// Hard rules (see conversation with product/ops on 2026-07-18):
//
// 1. NEVER auto-offline a worker who is currently "connected":
//      - last_heartbeat_at within FRESH_HEARTBEAT_MINUTES (15)
//      - fcm_token present and not stale/expired/invalid
//      - is_active = true
//      - is_blocked = false
//      - is_busy = false (i.e. not in an active booking)
//      - app_version >= app_config.min_worker_version_name
//
// 2. Auto-offline ONLY for a precise, recorded reason:
//      - heartbeat_timeout           (no heartbeat within HEARTBEAT_TIMEOUT_MINUTES)
//      - stale_fcm_token_missing     (token null)
//      - stale_fcm_token_<status>    (stale | expired | invalid)
//      - unsupported_app_version     (app_version < min_worker_version_name)
//
//    Reasons that must come from OTHER code paths, never this sweep:
//      - manual_toggle   (worker turned themselves off)
//      - logout          (worker logged out)
//      - admin_disable   (admin flipped is_active off)
//      - emergency_pause (admin-triggered emergency-pause-unreachable)
//
// 3. For every auto-offline we call set_worker_availability with the exact
//    reason so worker_status_history + workers.availability_last_source hold
//    a precise label (NOT the generic "system_auto_offline").
//
// 4. Restore: workers currently offline whose most recent availability_off row
//    was written by THIS watchdog (source starts with "heartbeat_timeout" /
//    "stale_fcm_token" / "unsupported_app_version") get flipped back on once
//    they satisfy every "connected" rule above. We never touch workers whose
//    last offline was worker_toggle / logout / admin_disable / emergency_pause.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const FRESH_HEARTBEAT_MINUTES = 15;
const HEARTBEAT_TIMEOUT_MINUTES = 30;

const SYSTEM_RESTORABLE_SOURCE_PREFIXES = [
  "heartbeat_timeout",
  "stale_fcm_token",
  "unsupported_app_version",
  "system_auto_offline", // legacy rows from the previous sweep
];

function semverLt(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const pa = a.replace(/[^0-9.]/g, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/[^0-9.]/g, "").split(".").map((n) => parseInt(n, 10) || 0);
  while (pa.length < 3) pa.push(0);
  while (pb.length < 3) pb.push(0);
  for (let i = 0; i < 3; i++) {
    if (pa[i] < pb[i]) return true;
    if (pa[i] > pb[i]) return false;
  }
  return false;
}

function classifyOfflineReason(
  w: any,
  now: number,
  freshCutoff: number,
  timeoutCutoff: number,
  minVersion: string | null,
): string | null {
  const hbMs = w.last_heartbeat_at ? new Date(w.last_heartbeat_at).getTime() : 0;
  const hasFreshHeartbeat = hbMs >= freshCutoff;
  const hasValidToken =
    !!w.fcm_token && !["stale", "expired", "invalid"].includes(w.fcm_token_status || "");
  const supportedVersion = !semverLt(w.app_version, minVersion);

  // Strict "connected" gate — never offline.
  if (
    hasFreshHeartbeat &&
    hasValidToken &&
    w.is_active &&
    !w.is_blocked &&
    !w.is_busy &&
    supportedVersion
  ) {
    return null;
  }

  // Heartbeat timeout auto-offline is DEPRECATED.
  // Workers remain available until manual toggle or admin action.
  return null;

  // Ambiguous — do NOT auto-offline. Leave alone.
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const denied = await gateDispatch(req, supabase, corsHeaders);
  if (denied) return denied;

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const dryRun = true; // Observe-only: never change worker availability.

  try {
    // 1. Load supported version gate.
    const { data: cfg } = await supabase
      .from("app_config")
      .select("min_worker_version_name")
      .limit(1)
      .maybeSingle();
    const minVersion: string | null = (cfg as any)?.min_worker_version_name || null;

    // 2. Load all workers we could possibly touch (active + inactive-if-currently-offline-by-system).
    const { data: workers, error } = await supabase
      .from("workers")
      .select(
        "id, full_name, is_active, is_available, is_blocked, is_busy, last_heartbeat_at, fcm_token, fcm_token_status, app_version, availability_last_source",
      )
      .eq("is_active", true);
    if (error) throw error;

    const now = Date.now();
    const freshCutoff = now - FRESH_HEARTBEAT_MINUTES * 60_000;
    const timeoutCutoff = now - HEARTBEAT_TIMEOUT_MINUTES * 60_000;

    const toPause: Array<{ id: string; full_name: string; reason: string; prev_available: boolean; last_heartbeat_at: string | null }> = [];
    const toRestore: Array<{ id: string; full_name: string; source_before: string | null }> = [];
    const skipped: Array<{ id: string; skip_reason: string }> = [];

    for (const w of workers || []) {
      const reason = classifyOfflineReason(w, now, freshCutoff, timeoutCutoff, minVersion);

      if (w.is_available) {
        // Currently available — should we offline?
        if (reason === null) {
          skipped.push({ id: w.id, skip_reason: "connected" });
        } else {
          toPause.push({
            id: w.id,
            full_name: w.full_name,
            reason,
            prev_available: true,
            last_heartbeat_at: w.last_heartbeat_at,
          });
        }
      } else {
        // Currently offline — restore only if we (or the legacy sweep) offlined
        // them AND they now satisfy every "connected" rule.
        const src = (w.availability_last_source || "").toLowerCase();
        const restorable = SYSTEM_RESTORABLE_SOURCE_PREFIXES.some((p) => src.startsWith(p));
        // Restore only when genuinely connected again. classifyOfflineReason no
        // longer reports disconnection, so check the connected gate explicitly.
        // Busy workers are owned by recompute_worker_busy — never restore them here.
        const hbMs = w.last_heartbeat_at ? new Date(w.last_heartbeat_at).getTime() : 0;
        const connected =
          hbMs >= freshCutoff &&
          !!w.fcm_token && !["stale", "expired", "invalid"].includes(w.fcm_token_status || "") &&
          w.is_active && !w.is_blocked && !w.is_busy &&
          !semverLt(w.app_version, minVersion);
        if (restorable && reason === null && connected) {
          toRestore.push({ id: w.id, full_name: w.full_name, source_before: w.availability_last_source });
        } else {
          skipped.push({
            id: w.id,
            skip_reason: reason ? `still_unreachable:${reason}` : `not_restorable_source:${src || "unknown"}`,
          });
        }
      }
    }

    if (dryRun) {
      return new Response(
        JSON.stringify({
          ok: true,
          dry_run: true,
          would_pause: toPause.length,
          would_restore: toRestore.length,
          skipped_connected: skipped.filter((s) => s.skip_reason === "connected").length,
          pause: toPause,
          restore: toRestore,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 3. Apply pauses with precise reason.
    let paused = 0;
    for (const p of toPause) {
      const { error: uErr } = await supabase.rpc("set_worker_availability", {
        p_worker_id: p.id,
        p_is_available: false,
        p_source: p.reason, // precise reason as source (no more "system_auto_offline")
        p_reason: p.reason,
        p_changed_by: null,
      });
      if (!uErr) {
        paused += 1;
        console.log(`[watchdog] paused worker=${p.id} reason=${p.reason} last_hb=${p.last_heartbeat_at ?? "null"}`);
      } else {
        console.error(`[watchdog] pause failed worker=${p.id}: ${uErr.message}`);
      }
    }

    // 4. Restore recovered workers.
    let restored = 0;
    for (const r of toRestore) {
      // Atomic compare-and-set: skipped if an admin/worker changed state since we read it.
      const { data: ok, error: uErr } = await supabase.rpc("watchdog_restore_worker_if_unchanged", {
        p_worker_id: r.id,
        p_expected_source: r.source_before,
      });
      if (uErr) {
        console.error(`[watchdog] restore failed worker=${r.id}: ${uErr.message}`);
      } else if (ok) {
        restored += 1;
        console.log(`[watchdog] restored worker=${r.id} previous_source=${r.source_before}`);
      } else {
        console.log(`[watchdog] restore skipped worker=${r.id}: state changed since read`);
      }
    }

    return new Response(
      JSON.stringify({ ok: true, paused, restored, considered: workers?.length || 0 }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[worker-health-watchdog] error", err);
    return new Response(
      JSON.stringify({ ok: false, error: String((err as Error).message) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});