// A worker UUID is never a credential; resolve ownership by workers.user_id.
// deno-lint-ignore no-explicit-any
export async function authorizeWorkerOwner(req: Request, db: any, workerId: string, serviceKey: string): Promise<boolean> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;
  if (serviceKey && token === serviceKey) return true;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user?.id) return false;
  const { data: worker, error: workerError } = await db.from("workers").select("id").eq("user_id", data.user.id).is("deleted_at", null).eq("id", workerId).maybeSingle();
  return !workerError && worker?.id === workerId;
}