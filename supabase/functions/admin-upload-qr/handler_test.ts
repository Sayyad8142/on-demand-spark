import { authorizeAdminClient, type AdminUserClient } from "../_shared/adminAuth.ts";
import { handleAdminQrUploadRequest } from "./handler.ts";

const assert = (value: boolean, message: string) => {
  if (!value) throw new Error(message);
};
const workerId = "11111111-1111-4111-8111-111111111111";
const validBody = JSON.stringify({ workerId, imageBase64: "data:image/png;base64,AA==" });

function client(userId: string | null, admin: boolean): AdminUserClient {
  return {
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null }, error: userId ? null : new Error("invalid") }) },
    rpc: async () => ({ data: admin, error: null }),
  };
}

async function requestFor(userId: string | null, admin: boolean, body = validBody) {
  let uploads = 0;
  const response = await handleAdminQrUploadRequest(
    new Request("https://example.invalid", { method: "POST", body }),
    {
      authorize: () => authorizeAdminClient(client(userId, admin)),
      upload: async () => {
        uploads++;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      },
    },
  );
  return { response, uploads };
}

Deno.test("anonymous QR uploads are rejected before storage access", async () => {
  const { response, uploads } = await requestFor(null, false);
  assert(response.status === 401 && uploads === 0, "anonymous upload reached storage");
});

Deno.test("customers and workers cannot use the Admin QR writer", async () => {
  for (const user of ["customer", "worker"]) {
    const { response, uploads } = await requestFor(user, false);
    assert(response.status === 403 && uploads === 0, `${user} reached Admin upload`);
  }
});

Deno.test("verified Admins retain the existing upload contract", async () => {
  const { response, uploads } = await requestFor("admin", true);
  assert(response.status === 200 && uploads === 1, "Admin upload was blocked");
});

Deno.test("invalid uploads and methods cannot reach storage", async () => {
  const invalid = await requestFor("admin", true, JSON.stringify({ workerId: "not-a-uuid" }));
  assert(invalid.response.status === 400 && invalid.uploads === 0, "invalid input reached storage");
  let uploads = 0;
  const response = await handleAdminQrUploadRequest(new Request("https://example.invalid"), {
    authorize: () => authorizeAdminClient(client("admin", true)),
    upload: async () => { uploads++; return new Response(); },
  });
  assert(response.status === 405 && uploads === 0, "GET reached storage");
});

Deno.test("OPTIONS does not require authentication", async () => {
  const response = await handleAdminQrUploadRequest(new Request("https://example.invalid", { method: "OPTIONS" }), {
    authorize: () => { throw new Error("must not authorize"); },
    upload: () => { throw new Error("must not upload"); },
  });
  assert(response.status === 200, "CORS preflight failed");
});
