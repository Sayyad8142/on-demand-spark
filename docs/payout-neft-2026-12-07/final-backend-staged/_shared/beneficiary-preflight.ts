// Mandatory Cashfree beneficiary preflight before any new payout or retry (ADMIN-PAYOUT-RETRY-0712).
// Read-only: never registers, edits or pays. A local "registered" flag alone is never enough.
import { authHeaders, type CashfreeCreds } from "./cashfree-beneficiary.ts";
import { evaluatePreflight, type PreflightReason } from "./payout-recovery-policy.ts";

// deno-lint-ignore no-explicit-any
export async function runBeneficiaryPreflight(db: any, creds: CashfreeCreds, workerId: string, beneficiaryId: string | null, f: typeof fetch = fetch): Promise<{ reason: PreflightReason; detail: Record<string, unknown> }> {
  const { data: w } = await db.from("workers").select("bank_account_number, ifsc_code, cashfree_beneficiary_id").eq("id", workerId).maybeSingle();
  const { data: map } = await db.from("worker_payout_beneficiaries").select("beneficiary_id").eq("worker_id", workerId).eq("provider", "cashfree").maybeSingle();
  const localId = beneficiaryId || w?.cashfree_beneficiary_id || null;
  let provider: { httpStatus: number; body: unknown } | null = null;
  if (localId && w?.bank_account_number && w?.ifsc_code) {
    try {
      const r = await f(`${creds.baseUrl}/payout/beneficiary?beneficiary_id=${encodeURIComponent(localId)}`, { method: "GET", headers: await authHeaders(creds) });
      provider = { httpStatus: r.status, body: await r.json().catch(() => null) };
    } catch { provider = null; }
  }
  const reason = evaluatePreflight({ localBeneficiaryId: localId, expectedBeneficiaryId: map?.beneficiary_id ?? null,
    currentAccount: w?.bank_account_number ?? null, currentIfsc: w?.ifsc_code ?? null, provider });
  return { reason, detail: { beneficiary_id: localId, mapped_beneficiary_id: map?.beneficiary_id ?? null, provider_http: provider?.httpStatus ?? null } };
}
