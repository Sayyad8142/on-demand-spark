import { assertEquals } from "jsr:@std/assert";
import { createGetMyFlatSizeHandler } from "./handler.ts";

const request = (method = "POST", token = "token") => new Request("https://example.test/functions/v1/get-my-flat-size", {
  method,
  headers: token ? { "x-firebase-token": token } : {},
  body: method === "POST" ? "{}" : undefined,
});
const deps = (overrides: Partial<Parameters<typeof createGetMyFlatSizeHandler>[0]> = {}) => ({
  extractToken: (req: Request) => req.headers.get("x-firebase-token") ?? "",
  verify: async (_token: string) => ({ uid: "verified-customer" }),
  lookupOwnFlatSize: async (_uid: string) => "2BHK",
  ...overrides,
});

Deno.test("OPTIONS and unsupported methods do not perform a lookup", async () => {
  let lookups = 0;
  const handler = createGetMyFlatSizeHandler(deps({ lookupOwnFlatSize: async () => { lookups++; return null; } }));
  assertEquals((await handler(request("OPTIONS", ""))).status, 200);
  assertEquals((await handler(request("GET"))).status, 405);
  assertEquals(lookups, 0);
});

Deno.test("missing or invalid identity is denied before privileged lookup", async () => {
  let lookups = 0;
  const handler = createGetMyFlatSizeHandler(deps({
    verify: async () => { throw new Error("invalid"); },
    lookupOwnFlatSize: async () => { lookups++; return "3BHK"; },
  }));
  assertEquals((await handler(request("POST", ""))).status, 401);
  assertEquals((await handler(request())).status, 401);
  assertEquals(lookups, 0);
});

Deno.test("verified Firebase identity alone selects the own flat", async () => {
  let seen = "";
  const handler = createGetMyFlatSizeHandler(deps({ lookupOwnFlatSize: async (uid) => { seen = uid; return "2BHK"; } }));
  const response = await handler(request());
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { flat_size: "2BHK" });
  assertEquals(seen, "verified-customer");
});

Deno.test("missing profile, link or size returns null without exposing another record", async () => {
  const handler = createGetMyFlatSizeHandler(deps({ lookupOwnFlatSize: async () => null }));
  assertEquals(await (await handler(request())).json(), { flat_size: null });
});

Deno.test("lookup failures return a generic error", async () => {
  const handler = createGetMyFlatSizeHandler(deps({ lookupOwnFlatSize: async () => { throw new Error("private database detail"); } }));
  const response = await handler(request());
  assertEquals(response.status, 500);
  assertEquals(await response.json(), { error: "flat_size_unavailable" });
});
