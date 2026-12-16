import { corsHeaders } from "../_shared/firebaseAuth.ts";

type Dependencies = {
  extractToken: (request: Request) => string;
  verify: (token: string) => Promise<{ uid: string }>;
  lookupOwnFlatSize: (firebaseUid: string) => Promise<string | null>;
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

/** Verifies identity before any privileged lookup; no caller-supplied customer/flat ID. */
export function createGetMyFlatSizeHandler(deps: Dependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    const token = deps.extractToken(request);
    if (!token) return json({ error: "not_authenticated" }, 401);

    let firebaseUid: string;
    try {
      firebaseUid = (await deps.verify(token)).uid;
      if (!firebaseUid) throw new Error("missing uid");
    } catch {
      return json({ error: "not_authenticated" }, 401);
    }

    try {
      return json({ flat_size: await deps.lookupOwnFlatSize(firebaseUid) });
    } catch {
      return json({ error: "flat_size_unavailable" }, 500);
    }
  };
}
