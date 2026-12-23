import { describe, expect, it, vi } from "vitest";
import { parsePayoutV2Status, canShowPayoutSchedule } from "../payoutV2Status";
import { payoutPhase } from "../payoutPhase";
import { payoutProviderText } from "../payoutProvider";
import { parseHistory, historyToConsolidated } from "../hybridPayoutApi";
import { parsePayoutInfoV1, statusFromCode } from "../payoutInfoV1";
import { mapPayoutStatus } from "../payoutDisplay";
import { sanitizeWorkerUpdate } from "../workerProfileColumns";
import { requestOwnBeneficiary } from "../bankOnboarding";
import { readWorkerEarnedTotals, earnedLedgerTotals } from "../workerEarnedTotals";
import type { EarningItem, HybridPayoutClient } from "../hybridPayoutApi";
import { readFileSync } from "node:fs";
import { extractBankDetailsFromFile } from "../bankDetailsExtraction";

const raw = (extra: Record<string, unknown> = {}) => ({
  instant_rail: "cashfree_neft", payout_mode: "instant", bank_eligible: true,
  successful_instant_count: 12, instant_limit: 10, reserved_count: 0,
  remaining_allowance: 9, available_instant_slots: 9,
  next_scheduled_payout_at: "2026-12-23T14:30:00Z", cashfree_execution_enabled: true,
  totals_inr: { paid: 300, processing: 200, pending: 500, held: 100, failed: 50, unpaid: 700 }, ...extra,
});
describe("current Cashfree and proposed RazorpayX bank compatibility", () => {
  it.each([["cashfree_neft", "cashfree", "NEFT"], ["cashfree_imps", "cashfree", "IMPS"], ["razorpayx_imps", "razorpayx", "IMPS"]])("reads %s without changing server counters", (rail, provider, method) => {
    const s = parsePayoutV2Status(raw({ instant_rail: rail, provider, execution_enabled: false }))!;
    expect(s).toMatchObject({ provider, transferMethod: method, executionEnabled: false, successfulInstantCount: 12, remainingAllowance: 9 });
    expect(payoutPhase({ mode: s.payoutMode, successful: 12, limit: 10, remaining: 9, bankReady: true, provider: s.provider }).phase).toBe("instant");
  });
  it("legacy Cashfree execution is supported, but never authorizes RazorpayX", () => {
    expect(parsePayoutV2Status(raw())?.executionEnabled).toBe(true);
    expect(parsePayoutV2Status(raw({ instant_rail: "razorpayx_imps" }))?.executionEnabled).toBe(false);
  });
  it("explicit execution OFF overrides a legacy ON", () => expect(parsePayoutV2Status(raw({ execution_enabled: false }))?.executionEnabled).toBe(false));
  it("malformed execution flags do not authorize a schedule", () => expect(canShowPayoutSchedule(parsePayoutV2Status(raw({ execution_enabled: "true" })))).toBe(false));
  it.each(["razorpayx_upi", "unknown", "smart_booking_v2"])("does not activate %s", rail => expect(parsePayoutV2Status(raw({ instant_rail: rail }))).toBeNull());
  it("conflicting provider and rail fail closed", () => expect(parsePayoutV2Status(raw({ provider: "razorpayx" }))).toBeNull());
  it.each([{ execution_enabled: false }, { bank_eligible: false }, { payout_mode: "held" }, { hold_reason: "owner_hold" }])("suppresses promises for %j", change => expect(canShowPayoutSchedule(parsePayoutV2Status(raw(change)))).toBe(false));
  it("permits only the server's enabled, ready, unheld schedule", () => expect(canShowPayoutSchedule(parsePayoutV2Status(raw()))).toBe(true));
  it("allows absent schedule without inventing one", () => expect(parsePayoutV2Status(raw({ next_scheduled_payout_at: null }))?.nextScheduledPayoutAt).toBe(""));
  it("bank save/readiness alone never invents a provider", () => expect(payoutPhase({ mode: "held", successful: 10, limit: 10, remaining: 0, bankReady: true })).toMatchObject({ phase: "held", provider: "none" }));
  it("preserves current per-day allowance rather than enforcing lifetime counts", () => expect(payoutPhase({ mode: "instant", successful: 12, limit: 10, remaining: 9, bankReady: true, provider: "cashfree" })).toMatchObject({ phase: "instant", remaining: 9 }));
  it("unknown provider is not labelled Cashfree/RazorpayX", () => expect(payoutProviderText("future_provider")).toBeNull());
  it("RazorpayX status never requests Cashfree registration", async () => {
    const invoke = vi.fn();
    expect(await requestOwnBeneficiary("own", invoke, async () => parsePayoutV2Status(raw({ instant_rail: "razorpayx_imps" })))).toBe("unavailable");
    expect(invoke).not.toHaveBeenCalled();
  });
  it("unavailable status never guesses the registration provider", async () => {
    const invoke = vi.fn(); await requestOwnBeneficiary("own", invoke, async () => null); expect(invoke).not.toHaveBeenCalled();
  });
});

describe("historical provider, final status and genuine UTR", () => {
  const item = (extra: Record<string, unknown> = {}) => ({ payout_id: "p1", payout_type: "instant", provider: "razorpayx", amount_inr: 300, status: "paid", raw_status: "paid", status_label: "Paid", status_code: "PAID", booking_count: 1, created_at: "2026-11-23T00:00:00Z", paid_at: "2026-11-23T01:00:00Z", utr: "BANK-REFERENCE", reference: "INTERNAL-ID", transfer_method_source: "provider_confirmed", transfer_method: "IMPS", ...extra });
  it.each(["cashfree", "razorpayx"])("keeps %s recorded provider, rail and reference", provider => {
    const view = historyToConsolidated(parseHistory({ items: [item({ provider })], next_cursor: null }).items[0]);
    expect(view).toMatchObject({ provider, transferMethod: "IMPS", bankReference: "BANK-REFERENCE" });
  });
  it("internal reference is never a UTR", () => {
    const parsed = parsePayoutInfoV1({ contract_version: 1, payout_mode: "daily", bank_status_code: "READY", items: [item({ utr: null })] })!;
    expect(parsed.items[0]).toMatchObject({ reference: "INTERNAL-ID", bankReference: null });
  });
  it.each(["PROCESSING", "TRANSFER_FAILED", "REVERSED", "UNKNOWN"])("no successful bank reference for %s", status => {
    const parsed = parsePayoutInfoV1({ contract_version: 1, payout_mode: "daily", bank_status_code: "READY", items: [item({ status_code: status })] })!;
    expect(parsed.items[0].bankReference).toBeNull();
  });
  it("malformed timestamp cannot confirm payment", () => { expect(mapPayoutStatus("paid", "bad-date")).toBe("processing"); expect(statusFromCode("PAID", "bad-date")).toBe("under_review"); });
  it("reversed remains distinct from failed or paid", () => expect(statusFromCode("REVERSED", "2026-11-23T00:00:00Z")).toBe("reversed"));
  it("workers cannot submit any provider identifiers through profile editing", () => expect(sanitizeWorkerUpdate({ full_name: "A", razorpay_contact_id: "other", razorpay_bank_fund_account_id: "other", razorpay_vpa_fund_account_id: "other", razorpay_fund_account_id: "other", cashfree_beneficiary_id: "other" })).toEqual({ full_name: "A" }));
});

describe("complete earning ledger, failures, pagination and interruption", () => {
  const earning = (id: string, status = "failed", earningInr = 100, completedAt = "2026-12-23T00:00:00Z") => ({ earningId: id, status, earningInr, completedAt } as EarningItem);
  it("failed and held earnings remain earned without summing overlapping balances", () => expect(earnedLedgerTotals([earning("a"), earning("b", "held"), earning("c", "paid")], "2026-12-23T01:00:00Z")).toEqual({ total: 300, today: 300, month: 300 }));
  it("IST month uses the server time across midnight", () => expect(earnedLedgerTotals([earning("a", "paid", 90, "2026-12-31T19:00:00Z")], "2026-12-31T19:01:00Z")).toEqual({ total: 90, today: 90, month: 90 }));
  it("refund ledger reversals are not new earned money", () => expect(earnedLedgerTotals([earning("a", "reversed")], "2026-12-23T00:00:00Z").total).toBe(0));
  it("includes complete historical pages with no worker id sent", async () => {
    const getEarnings = vi.fn().mockResolvedValueOnce({ items: [earning("a")], nextCursor: "next" }).mockResolvedValueOnce({ items: [earning("b", "paid")], nextCursor: null });
    const client = { getSummary: async () => ({ generatedAt: "2026-12-23T00:00:00Z" }), getEarnings } as unknown as HybridPayoutClient;
    expect(await readWorkerEarnedTotals(client)).toEqual({ total: 200, today: 200, month: 200 });
    expect(getEarnings.mock.calls).toEqual([[null, null, 50], [null, "next", 50]]);
  });
  it("account switch during continuation cannot mix another account's money", async () => {
    const matches = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const getEarnings = vi.fn().mockResolvedValue({ items: [earning("a")], nextCursor: "next" });
    const client = { getSummary: async () => ({ generatedAt: "2026-12-23T00:00:00Z" }), getEarnings } as unknown as HybridPayoutClient;
    await expect(readWorkerEarnedTotals(client, "account-a", matches)).rejects.toThrow("earning_account_changed");
    expect(getEarnings).toHaveBeenCalledTimes(1);
  });
  it("signed-out total reads never call the ledger", async () => {
    const getSummary = vi.fn();
    await expect(readWorkerEarnedTotals({ getSummary } as unknown as HybridPayoutClient, "account-a", async () => false)).rejects.toThrow("earning_account_changed");
    expect(getSummary).not.toHaveBeenCalled();
  });
  it("interrupted continuation never returns a partial lifetime total", async () => {
    const client = { getSummary: async () => ({ generatedAt: "2026-12-23T00:00:00Z" }), getEarnings: vi.fn().mockResolvedValueOnce({ items: [earning("a")], nextCursor: "next" }).mockRejectedValueOnce(new Error("offline")) } as unknown as HybridPayoutClient;
    await expect(readWorkerEarnedTotals(client)).rejects.toThrow("offline");
  });
  it("repeated cursor/row fails closed rather than double-counting", async () => {
    const client = { getSummary: async () => ({ generatedAt: "2026-12-23T00:00:00Z" }), getEarnings: async () => ({ items: [earning("a")], nextCursor: "same" }) } as unknown as HybridPayoutClient;
    await expect(readWorkerEarnedTotals(client)).rejects.toThrow("earning_ledger_changed_retry");
  });
});

describe("retired legacy endpoints — executable source checks, not live deployment", () => {
  it.each(["extract-bank-details", "create-worker-payout-account"])("%s never reads body, writes bank fields or calls a provider", async name => {
    const source = readFileSync(`supabase/functions/${name}/index.ts`, "utf8").replace(/^import .*;\n/m, "");
    let handler: (req: Request) => Response;
    new Function("Deno", "corsHeaders", source)({ serve: (fn: typeof handler) => { handler = fn; } }, {});
    const json = vi.fn(); const response = handler!({ method: "POST", json } as unknown as Request);
    expect(response.status).toBe(410); expect(await response.json()).toEqual({ success: false, error: "legacy_workflow_retired" }); expect(json).not.toHaveBeenCalled();
    expect(handler!({ method: "OPTIONS" } as Request).status).toBe(200);
  });
  it("old image helper cannot upload a document", async () => await expect(extractBankDetailsFromFile(new File(["synthetic"], "test.png"))).rejects.toThrow("legacy_workflow_retired"));
});