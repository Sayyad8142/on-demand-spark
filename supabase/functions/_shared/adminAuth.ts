export interface AdminUserClient {
  auth: {
    getUser: () => Promise<{
      data: { user: { id: string } | null };
      error: unknown;
    }>;
  };
  rpc: (name: "is_admin") => PromiseLike<{ data: unknown; error: unknown }>;
}

export type AdminAuthorization =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403 | 500; error: string };

/** Verify the caller first; only a caller-scoped client may decide Admin status. */
export async function authorizeAdminClient(
  client: AdminUserClient,
): Promise<AdminAuthorization> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user?.id) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const { data: isAdmin, error: roleError } = await client.rpc("is_admin");
  if (roleError) {
    return { ok: false, status: 500, error: "Authorization unavailable" };
  }
  if (isAdmin !== true) {
    return { ok: false, status: 403, error: "Admin access required" };
  }

  return { ok: true, userId: data.user.id };
}
