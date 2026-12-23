import { describe, it, expect, vi } from "vitest";
import { parseEarningSummary } from "../earningSummary";
import { createHybridPayoutClient } from "../hybridPayoutApi";
import { readWorkerEarnedTotals } from "../workerEarnedTotals";

export const fixture = { all_time_paise: 108001, today_paise: 10001, week_paise: 25001, month_paise: 50001, ledger_revision: 4, generated_at: "2026-12-23T08:00:00Z" };
describe("Admin Phase 3 canonical earning summary", () => {
  it("reads exact integer paise and literal revision", () => expect(parseEarningSummary(fixture)).toEqual(fixture));
  it.each(["all_time_paise", "today_paise", "week_paise", "month_paise", "ledger_revision"])("rejects malformed %s", key => {
    for (const value of [-1, 0.1, "100", null, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) expect(() => parseEarningSummary({ ...fixture, [key]: value })).toThrow("malformed");
  });
  it.each([null, [], {}, { ...fixture, generated_at: "bad" }, { ...fixture, generated_at: "2026-12-23T08:00:00" }, { ...fixture, generated_at: undefined, as_of: fixture.generated_at }])("does not invent missing contract fields", value => expect(() => parseEarningSummary(value)).toThrow("malformed"));
  it("one summary RPC, no arguments or full-history pages", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: fixture, error: null });
    const result = await readWorkerEarnedTotals(createHybridPayoutClient(rpc, true), "own", async () => true);
    expect(rpc.mock.calls).toEqual([["get_my_earning_summary"]]);
    expect(result).toEqual({ total: 1080.01, today: 100.01, week: 250.01, month: 500.01, ledgerRevision: 4, asOf: fixture.generated_at, source: "canonical" });
  });
  it.each(["PGRST202", "42883"])("only %s allows current-backend fallback", async code => {
    const rpc = vi.fn().mockResolvedValue({ error: { code }, data: null });
    const client = createHybridPayoutClient(rpc, true);
    const getSummary = vi.spyOn(client, "getSummary").mockResolvedValue({ generatedAt: fixture.generated_at } as never);
    const getEarnings = vi.spyOn(client, "getEarnings").mockResolvedValue({ items: [{ earningId: "a", status: "failed", earningInr: 100, completedAt: fixture.generated_at } as never, { earningId: "b", status: "held", earningInr: 50, completedAt: fixture.generated_at } as never, { earningId: "c", status: "reversed", earningInr: 200, completedAt: fixture.generated_at } as never], nextCursor: null });
    expect(await readWorkerEarnedTotals(client)).toEqual({ total: 150, today: 150, week: 150, month: 150 });
    expect(getSummary).toHaveBeenCalledTimes(1); expect(getEarnings).toHaveBeenCalledTimes(1);
  });
  it.each(["42501", "401", "500", "PGRST301"])("never falls back on %s", async code => {
    const rpc = vi.fn().mockResolvedValue({ error: { code }, data: null });
    await expect(readWorkerEarnedTotals(createHybridPayoutClient(rpc, true))).rejects.toThrow("request_failed");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("malformed and interrupted responses do not load the ledger", async () => {
    for (const rpc of [vi.fn().mockResolvedValue({ data: {}, error: null }), vi.fn().mockRejectedValue(new Error("offline"))]) {
      await expect(readWorkerEarnedTotals(createHybridPayoutClient(rpc, true))).rejects.toThrow(); expect(rpc).toHaveBeenCalledTimes(1);
    }
  });
  it("account switching refuses a late canonical response", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: fixture, error: null });
    const matches = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false);
    await expect(readWorkerEarnedTotals(createHybridPayoutClient(rpc, true), "own", matches)).rejects.toThrow("earning_account_changed");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("restart requests fresh server revision rather than persisting money", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: fixture, error: null }).mockResolvedValueOnce({ data: { ...fixture, ledger_revision: 5 }, error: null });
    const client = createHybridPayoutClient(rpc, true);
    expect((await readWorkerEarnedTotals(client)).ledgerRevision).toBe(4);
    expect((await readWorkerEarnedTotals(client)).ledgerRevision).toBe(5);
  });
});