// Cashfree Payouts v2 IMPS helpers (26 Nov 2026). Transfers only through guardedProviderFetch (three-lock hard stop).
// Balance and status reads are read-only.
import { authHeaders, type CashfreeCreds } from "./cashfree-beneficiary.ts";
import { bankExecutionAllowed, guardedProviderFetch } from "./payout-hard-stop.ts";

export interface ImpsTransfer { transferId: string; beneficiaryId: string; amountPaise: number; remarks: string; mode?: "neft" | "imps" | "upi" }

export function buildImpsBody(t: ImpsTransfer) {
  if (!/^[A-Za-z0-9_]{1,40}$/.test(t.transferId)) throw new Error("bad_transfer_id");
  if (!t.beneficiaryId) throw new Error("no_beneficiary");
  if (!Number.isInteger(t.amountPaise) || t.amountPaise <= 0) throw new Error("bad_amount");
  if (t.mode !== undefined && t.mode !== "neft") throw new Error("neft_required");
  return {
    transfer_id: t.transferId,
    transfer_amount: Number((t.amountPaise / 100).toFixed(2)),
    transfer_currency: "INR",
    // Cashfree Payouts V2 transfer_mode values are lowercase ("neft", "imps", "upi"). NEFT is the default (ADMIN-PAYOUT-NEFT-0712); never falls back.
    transfer_mode: "neft",
    beneficiary_details: { beneficiary_id: t.beneficiaryId },
    transfer_remarks: t.remarks.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 70),
  };
}

/** Balance in paise (read-only). Cashfree balance is a v1 API: authorize for a bearer token, then getBalance.
 *  Returns available balance (ledger minus Cashfree's own pending transfers). */
export function v1Host(baseUrl: string) {
  return /sandbox|gamma|test/i.test(baseUrl) ? "https://payout-gamma.cashfree.com" : "https://payout-api.cashfree.com";
}
export async function getBalancePaise(c: CashfreeCreds, f: typeof fetch = fetch): Promise<number> {
  const h = await authHeaders(c) as Record<string, string>;
  const host = v1Host(c.baseUrl);
  const a = await f(`${host}/payout/v1/authorize`, { method: "POST", headers: {
    "X-Client-Id": h["x-client-id"], "X-Client-Secret": h["x-client-secret"], "X-Cf-Signature": h["X-Cf-Signature"] } });
  const aj = await a.json().catch(() => ({}));
  const token = aj?.data?.token;
  if (!token) throw new Error(`cashfree_authorize_failed:${aj?.subCode ?? a.status}:${String(aj?.message ?? "").slice(0, 80)}`);
  const r = await f(`${host}/payout/v1/getBalance`, { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  const j = await r.json().catch(() => ({}));
  const v = Number(j?.data?.availableBalance);
  if (!r.ok || !Number.isFinite(v)) throw new Error(`cashfree_balance_unavailable:${j?.subCode ?? r.status}:${String(j?.message ?? "").slice(0, 80)}`);
  return Math.round(v * 100);
}

export async function getTransferStatus(c: CashfreeCreds, transferId: string, f: typeof fetch = fetch) {
  const r = await f(`${c.baseUrl}/payout/transfers?transfer_id=${encodeURIComponent(transferId)}`, { headers: await authHeaders(c) });
  const body = await r.json().catch(() => ({}));
  return { httpStatus: r.status, body, status: String(body?.status || ""), utr: String(body?.transfer_utr || body?.utr || ""), reason: String(body?.status_description || ""), retryAfter: r.headers.get("retry-after") };
}

// deno-lint-ignore no-explicit-any
export async function sendImps(client: any, c: CashfreeCreds, t: ImpsTransfer, doFetch: typeof fetch = fetch) {
  const gate = await bankExecutionAllowed(client);
  if (!gate.allowed) throw new Error(`bank_execution_disabled:${gate.reason}`);
  const body = buildImpsBody(t);
  const r = await guardedProviderFetch(client, `${c.baseUrl}/payout/transfers`,
    { method: "POST", headers: await authHeaders(c), body: JSON.stringify(body) }, doFetch);
  return { httpStatus: r.status, body: await r.json().catch(() => null) };
}

export function hasSufficientBalance(availablePaise: number, inFlightPaise: number, companyExpensePaise: number) {
  if (![availablePaise, inFlightPaise, companyExpensePaise].every(n => Number.isSafeInteger(n) && n >= 0) || companyExpensePaise === 0) return false;
  return availablePaise - inFlightPaise >= companyExpensePaise;
}
