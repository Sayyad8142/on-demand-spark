// Provider-level hard stop. Every code path that could call a bank provider must call this
// immediately before the HTTP request. Fails CLOSED on any missing value or error.
// Three independent switches must all be ON:
//   1. Edge secret PAYOUT_BANK_EXECUTION === "enabled"     (deployment-level, set by owner)
//   2. DB payout_bank_execution_allowed() === true            (hybrid_payout_settings.bank_execution_enabled
//                                                              AND payout_provider_config.payout_auto_enabled)
//   3. PAYOUT_MODE === "live"                                 (existing switch; anything else = simulated)
export type HardStopResult = { allowed: true } | { allowed: false; reason: string };

type RpcClient = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };

export async function bankExecutionAllowed(
  client: RpcClient,
  env: (k: string) => string | undefined = (k) => Deno.env.get(k),
): Promise<HardStopResult> {
  if (env("PAYOUT_BANK_EXECUTION") !== "enabled") return { allowed: false, reason: "edge_switch_off" };
  if ((env("PAYOUT_MODE") ?? "test").toLowerCase() !== "live") return { allowed: false, reason: "payout_mode_not_live" };
  try {
    const { data, error } = await client.rpc("payout_bank_execution_allowed");
    if (error) return { allowed: false, reason: "db_check_error" };
    if (data !== true) return { allowed: false, reason: "db_switch_off" };
  } catch (_) {
    return { allowed: false, reason: "db_check_exception" };
  }
  return { allowed: true };
}

/** Wrap the provider fetch so no caller can reach the network without passing the stop. */
export async function guardedProviderFetch(
  client: RpcClient,
  input: string,
  init: RequestInit,
  doFetch: typeof fetch = fetch,
  env?: (k: string) => string | undefined,
): Promise<Response> {
  const gate = await bankExecutionAllowed(client, env);
  if (!gate.allowed) throw new Error(`bank_execution_disabled:${gate.reason}`);
  return doFetch(input, init);
}
