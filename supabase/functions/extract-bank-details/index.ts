import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

/** Retired legacy endpoint. No body/image parsing, credentials, provider call or database write.
 * Source-only security remediation: deployment requires separate owner approval.
 * Local passbook OCR and the authorized registration/bank RPCs remain unchanged.
 */
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return new Response(JSON.stringify({ success: false, error: "legacy_workflow_retired" }), {
    status: 410, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
});
