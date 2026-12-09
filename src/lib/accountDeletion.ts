import { supabase } from "@/integrations/supabase/client";

export type AccountDeletionStatus = "none" | "pending" | "approved" | "rejected" | "completed";
export type AccountDeletionError = "active_booking" | "outstanding_earnings" | "worker_not_found" | "not_signed_in" | "unavailable" | "unknown";
export type AccountDeletionOutcome =
  | { kind: "pending"; status: "pending" | "approved"; alreadyRequested: boolean }
  | { kind: "completed" }
  | { kind: "error"; error: AccountDeletionError };

type RpcError = { message?: string; code?: string } | null;
type LooseRpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: RpcError }>;
const defaultCall = supabase.rpc.bind(supabase) as unknown as LooseRpc;
const STATUSES = new Set<AccountDeletionStatus>(["none", "pending", "approved", "rejected", "completed"]);

function unavailable(error: RpcError): boolean {
  return /PGRST202|42883|Could not find the function/i.test(`${error?.message ?? ""} ${error?.code ?? ""}`);
}

export function parseAccountDeletionOutcome(data: unknown, error: RpcError): AccountDeletionOutcome {
  if (error) {
    const message = `${error.message ?? ""} ${error.code ?? ""}`;
    if (unavailable(error)) return { kind: "error", error: "unavailable" };
    if (/28000|not_signed_in|Not authenticated/i.test(message)) return { kind: "error", error: "not_signed_in" };
    return { kind: "error", error: "unknown" };
  }
  const value = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null;
  if (value?.success === true && value.status === "completed") return { kind: "completed" };
  if (value?.success === true && (value.status === "pending" || value.status === "approved")) {
    return { kind: "pending", status: value.status, alreadyRequested: value.outcome === "already_requested" };
  }
  const code = value?.error;
  if (code === "active_booking" || code === "outstanding_earnings" || code === "worker_not_found" || code === "not_signed_in") {
    return { kind: "error", error: code };
  }
  return { kind: "error", error: "unknown" };
}

let inFlight: Promise<AccountDeletionOutcome> | null = null;

/** The session identifies the account server-side. No user/worker ID or privileged Admin API is supplied by the phone. */
export function requestMyAccountDeletion(call: LooseRpc = defaultCall): Promise<AccountDeletionOutcome> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const { data, error } = await call("request_worker_account_deletion");
      return parseAccountDeletionOutcome(data, error);
    } catch {
      return { kind: "error", error: "unknown" };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export async function readMyAccountDeletionStatus(call: LooseRpc = defaultCall): Promise<AccountDeletionStatus | null> {
  try {
    const { data, error } = await call("get_my_worker_account_deletion_status");
    if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
    const status = (data as Record<string, unknown>).status;
    return typeof status === "string" && STATUSES.has(status as AccountDeletionStatus) ? status as AccountDeletionStatus : null;
  } catch {
    return null;
  }
}
