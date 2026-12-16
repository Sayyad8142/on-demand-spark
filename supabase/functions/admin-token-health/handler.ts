import { z } from "npm:zod@3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import type { AdminAuthorization } from "../_shared/adminAuth.ts";

const querySchema = z.object({
  search: z.string().trim().max(100).default(""),
  limit: z.coerce.number().int().min(0).max(500).default(200),
  filter: z.enum([
    "",
    "failures3",
    "permdenied",
    "overlay_missing",
    "notif_missing",
    "noheartbeat30",
  ]).default(""),
});

export type AdminTokenHealthQuery = z.infer<typeof querySchema>;

interface Dependencies {
  authorize: () => Promise<AdminAuthorization>;
  load: (query: AdminTokenHealthQuery) => Promise<unknown>;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

export async function handleAdminTokenHealthRequest(
  req: Request,
  deps: Dependencies,
): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "GET") return json(405, { error: "Method not allowed" });

  try {
    const authorization = await deps.authorize();
    if (!authorization.ok) {
      return json(authorization.status, { error: authorization.error });
    }

    const parsed = querySchema.safeParse({
      search: new URL(req.url).searchParams.get("search") ?? undefined,
      limit: new URL(req.url).searchParams.get("limit") ?? undefined,
      filter: new URL(req.url).searchParams.get("filter") ?? undefined,
    });
    if (!parsed.success) {
      return json(400, {
        error: "Invalid query",
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    return json(200, await deps.load(parsed.data));
  } catch {
    console.error("admin-token-health request failed");
    return json(500, { error: "Internal server error" });
  }
}
