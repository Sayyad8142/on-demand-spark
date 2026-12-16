import {
  type AdminUserClient,
  authorizeAdminClient,
} from "../_shared/adminAuth.ts";
import { handleAdminTokenHealthRequest } from "./handler.ts";

const assert = (value: boolean, message: string) => {
  if (!value) throw new Error(message);
};

function client(
  userId: string | null,
  admin: boolean,
  roleError = false,
): AdminUserClient {
  return {
    auth: {
      getUser: async () => ({
        data: { user: userId ? { id: userId } : null },
        error: userId ? null : new Error("invalid"),
      }),
    },
    rpc: async (name) => {
      assert(name === "is_admin", "wrong role check");
      return {
        data: admin,
        error: roleError ? new Error("unavailable") : null,
      };
    },
  };
}

async function responseFor(
  userId: string | null,
  admin: boolean,
  roleError = false,
) {
  let loads = 0;
  const response = await handleAdminTokenHealthRequest(
    new Request("https://example.invalid?limit=0"),
    {
      authorize: () => authorizeAdminClient(client(userId, admin, roleError)),
      load: async () => {
        loads++;
        return { workers: [], count: 0 };
      },
    },
  );
  return { response, loads };
}

Deno.test("anonymous and invalid sessions are rejected before privileged reads", async () => {
  const { response, loads } = await responseFor(null, false);
  assert(
    response.status === 401 && loads === 0,
    "anonymous caller reached worker data",
  );
});

Deno.test("customers and workers are forbidden even with valid sessions", async () => {
  for (const userId of ["customer-fixture", "worker-fixture"]) {
    const { response, loads } = await responseFor(userId, false);
    assert(
      response.status === 403 && loads === 0,
      `${userId} reached worker data`,
    );
  }
});

Deno.test("ordinary and privileged Admin roles can use the read-only diagnostic", async () => {
  for (const userId of ["ordinary-admin-fixture", "privileged-admin-fixture"]) {
    const { response, loads } = await responseFor(userId, true);
    assert(
      response.status === 200 && loads === 1,
      `${userId} was incorrectly rejected`,
    );
  }
});

Deno.test("a service key without a verified user and Admin role is not enough", async () => {
  const { response, loads } = await responseFor(null, false);
  assert(
    response.status === 401 && loads === 0,
    "unverified internal request reached worker data",
  );
});

Deno.test("role-check failure fails closed without reading worker data", async () => {
  const { response, loads } = await responseFor("admin-fixture", false, true);
  assert(
    response.status === 500 && loads === 0,
    "role-check failure was treated as authorization",
  );
});

Deno.test("invalid filters and methods cannot reach the privileged loader", async () => {
  for (
    const req of [
      new Request("https://example.invalid?filter=unexpected"),
      new Request("https://example.invalid?limit=501"),
      new Request("https://example.invalid", { method: "POST" }),
    ]
  ) {
    let loads = 0;
    const response = await handleAdminTokenHealthRequest(req, {
      authorize: () => authorizeAdminClient(client("admin-fixture", true)),
      load: async () => {
        loads++;
        return {};
      },
    });
    assert(
      (response.status === 400 || response.status === 405) && loads === 0,
      "invalid request reached loader",
    );
  }
});

Deno.test("OPTIONS remains available without exposing data", async () => {
  const response = await handleAdminTokenHealthRequest(
    new Request("https://example.invalid", { method: "OPTIONS" }),
    {
      authorize: () => {
        throw new Error("must not authenticate preflight");
      },
      load: () => {
        throw new Error("must not load");
      },
    },
  );
  assert(response.status === 200, "CORS preflight failed");
});
