export interface WorkerUserClient {
  auth: {
    getUser: () => Promise<{
      data: { user: { id: string } | null };
      error: unknown;
    }>;
  };
}

export type WorkerAuthorization =
  | { ok: true; userId: string; worker: any; serviceClient: any }
  | { ok: false; status: 401 | 403 | 500; error: string };

/**
 * Verify the login before creating a privileged client, then bind the worker
 * to that login. Caller-supplied worker IDs and phone numbers are never used.
 */
export async function authorizeWorkerClient(
  userClient: WorkerUserClient,
  createServiceClient: () => any,
  columns: string,
): Promise<WorkerAuthorization> {
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user?.id) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const serviceClient = createServiceClient();
  const { data: worker, error: workerError } = await serviceClient
    .from("workers")
    .select(columns)
    .eq("user_id", data.user.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (workerError) {
    return { ok: false, status: 500, error: "Authorization unavailable" };
  }
  if (!worker) {
    return { ok: false, status: 403, error: "Worker access required" };
  }

  return {
    ok: true,
    userId: data.user.id,
    worker,
    serviceClient,
  };
}
