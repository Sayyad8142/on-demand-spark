import { authorizeWorkerClient } from "./workerAuth.ts";

const assert = (value: boolean, message: string) => {
  if (!value) throw new Error(message);
};

function userClient(userId: string | null, roleError = false) {
  return {
    auth: {
      getUser: async () => ({
        data: { user: userId ? { id: userId } : null },
        error: userId ? null : new Error("invalid"),
      }),
    },
  };
}

function serviceFactory(expectedUserId: string, worker: unknown, workerError: unknown = null) {
  const calls: string[] = [];
  const factory = () => ({
    from: (table: string) => {
      calls.push(table);
      return {
        select: (columns: string) => {
          calls.push(`select:${columns}`);
          return {
            eq: (column: string, value: string) => {
              calls.push(`${column}:${value}`);
              assert(column === "user_id" && value === expectedUserId, "worker was not bound to verified login");
              return {
                is: (column: string, value: null) => {
                  calls.push(`${column}:${String(value)}`);
                  return { maybeSingle: async () => ({ data: worker, error: workerError }) };
                },
              };
            },
          };
        },
      };
    },
  });
  return { factory, calls };
}

Deno.test("anonymous callers cannot create a privileged client", async () => {
  let created = 0;
  const result = await authorizeWorkerClient(userClient(null), () => {
    created++;
    throw new Error("must not create");
  }, "id");
  assert(!result.ok && result.status === 401 && created === 0, "anonymous caller reached privileged lookup");
});

Deno.test("worker identity comes only from the verified login", async () => {
  const { factory, calls } = serviceFactory("worker-a-login", { id: "worker-a" });
  const result = await authorizeWorkerClient(userClient("worker-a-login"), factory, "id,community");
  assert(result.ok && result.worker.id === "worker-a", "own worker was not resolved");
  assert(calls.includes("user_id:worker-a-login") && calls.includes("deleted_at:null"), "ownership predicates missing");
});

Deno.test("customers and unknown workers are forbidden", async () => {
  const { factory } = serviceFactory("customer-login", null);
  const result = await authorizeWorkerClient(userClient("customer-login"), factory, "id");
  assert(!result.ok && result.status === 403, "non-worker received worker access");
});

Deno.test("worker lookup failures fail closed", async () => {
  const { factory } = serviceFactory("worker-login", null, new Error("unavailable"));
  const result = await authorizeWorkerClient(userClient("worker-login"), factory, "id");
  assert(!result.ok && result.status === 500, "lookup failure was treated as authorized");
});
