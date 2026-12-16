import { z } from "npm:zod@3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import type { AdminAuthorization } from "../_shared/adminAuth.ts";

const uploadSchema = z.object({
  workerId: z.string().uuid(),
  imageBase64: z.string().min(1).max(15_000_000),
  upiId: z.string().trim().max(320).optional(),
  upiPayload: z.string().max(10_000).optional(),
});

export type AdminQrUpload = z.infer<typeof uploadSchema>;

interface Dependencies {
  authorize: () => Promise<AdminAuthorization>;
  upload: (input: AdminQrUpload) => Promise<Response>;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

export async function handleAdminQrUploadRequest(req: Request, deps: Dependencies): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const authorization = await deps.authorize();
    if (!authorization.ok) return json(authorization.status, { error: authorization.error });

    const parsed = uploadSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json(400, { error: "Invalid upload", fields: parsed.error.flatten().fieldErrors });
    }
    return await deps.upload(parsed.data);
  } catch {
    console.error("admin-upload-qr request failed");
    return json(500, { error: "Internal server error" });
  }
}
