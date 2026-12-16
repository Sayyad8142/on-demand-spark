import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { authorizeAdminClient } from "../_shared/adminAuth.ts";
import { handleAdminQrUploadRequest } from "./handler.ts";

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const authorization = req.headers.get("Authorization") ?? "";
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: authorization ? { Authorization: authorization } : {} },
  });

  return await handleAdminQrUploadRequest(req, {
    authorize: async () => {
      if (!authorization.startsWith("Bearer ") || authorization.slice(7).trim().length === 0) {
        return { ok: false, status: 401, error: "Unauthorized" };
      }
      return await authorizeAdminClient(userClient);
    },
    upload: async ({ workerId, imageBase64, upiId, upiPayload }) => {
      try {
        // The privileged client cannot exist until the caller's Admin role is verified.
        const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: worker, error: workerError } = await supabase
          .from("workers")
          .select("id, full_name, user_id")
          .eq("id", workerId)
          .single();

        if (workerError || !worker) {
          return new Response(JSON.stringify({ error: "Worker not found" }), {
            status: 404,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
        const imageBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
        const filePath = `${worker.user_id || workerId}/upi-qr.png`;

        await supabase.storage.from("worker-upi-qr").remove([filePath]);
        const { error: uploadError } = await supabase.storage
          .from("worker-upi-qr")
          .upload(filePath, imageBytes, { contentType: "image/png", upsert: true });

        if (uploadError) {
          console.error("admin-upload-qr storage upload failed");
          return new Response(JSON.stringify({ error: "Storage upload failed" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const { data: urlData } = supabase.storage.from("worker-upi-qr").getPublicUrl(filePath);
        const publicUrl = urlData.publicUrl;
        const updatePayload: Record<string, unknown> = {
          upi_qr_url: publicUrl,
          upi_qr_uploaded_at: new Date().toISOString(),
        };
        if (upiId) updatePayload.upi_id = upiId;
        if (upiPayload) updatePayload.upi_qr_payload = upiPayload;

        const { error: updateError } = await supabase
          .from("workers")
          .update(updatePayload)
          .eq("id", workerId);

        if (updateError) {
          console.error("admin-upload-qr worker update failed");
          return new Response(JSON.stringify({ error: "Worker update failed" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({
          success: true,
          publicUrl,
          workerId,
          workerName: worker.full_name,
        }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch {
        console.error("admin-upload-qr upload failed");
        return new Response(JSON.stringify({ error: "Internal server error" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    },
  });
});
