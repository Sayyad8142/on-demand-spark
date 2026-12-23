import { samePayoutSession } from "@/lib/upiOnboarding";
import { createHybridPayoutClient, type EarningItem, type HybridPayoutClient } from "@/lib/hybridPayoutApi";
import { istDayKey, istMonthKey, istStartOfWeek } from "@/lib/payoutDisplay";
import { EarningSummaryError } from "@/lib/earningSummary";

export const WORKER_EARNED_TOTALS_KEY = "worker-earned-totals";
export interface WorkerEarnedTotals { total: number; today: number; month: number; week?: number; ledgerRevision?: number; asOf?: string; source?: "canonical" | "legacy" }
/** Sum persisted earning-ledger values only; a failed transfer does not erase an earning. */
export function earnedLedgerTotals(rows: EarningItem[], serverNow: string, includeWeek = false): WorkerEarnedTotals {
  const totals = { total: 0, today: 0, month: 0 };
  let week = 0;
  const day = istDayKey(serverNow), month = istMonthKey(serverNow);
  for (const row of rows) {
    // A ledger reversal is a refunded earning, distinct from a failed/reversed payout attempt.
    if (row.status === "reversed" || Date.parse(row.completedAt) > Date.parse(serverNow)) continue;
    totals.total += row.earningInr;
    if (Date.parse(row.completedAt) >= istStartOfWeek(serverNow).getTime()) week += row.earningInr;
    if (istDayKey(row.completedAt) === day) totals.today += row.earningInr;
    if (istMonthKey(row.completedAt) === month) totals.month += row.earningInr;
  }
  return includeWeek ? { ...totals, week } : totals;
}
const api = createHybridPayoutClient(undefined, true);
/** Complete own-session ledger or an error; never label a truncated page as a lifetime total. */
export async function readWorkerEarnedTotals(client: HybridPayoutClient = api, accountId?: string, sessionMatches: (id: string) => Promise<boolean> = samePayoutSession): Promise<WorkerEarnedTotals> {
  const guard = async () => { if (accountId && !await sessionMatches(accountId)) throw new Error("earning_account_changed"); };
  await guard();
  if (client.getEarningSummary) {
    try {
      const s = await client.getEarningSummary();
      await guard();
      return { total: s.all_time_paise / 100, today: s.today_paise / 100, week: s.week_paise / 100,
        month: s.month_paise / 100, ledgerRevision: s.ledger_revision, asOf: s.generated_at, source: "canonical" };
    } catch (error) {
      await guard();
      if (!(error instanceof EarningSummaryError) || error.code !== "missing_reader") throw error;
    }
  }
  const summary = await client.getSummary();
  await guard();
  const rows = new Map<string, EarningItem>();
  const cursors = new Set<string>();
  let cursor: string | null = null;
  for (let page = 0; page < 100; page++) {
    await guard();
    const result = await client.getEarnings(null, cursor, 50);
    await guard();
    for (const row of result.items) {
      if (rows.has(row.earningId)) throw new Error("earning_ledger_changed_retry");
      rows.set(row.earningId, row);
    }
    if (!result.nextCursor) return earnedLedgerTotals([...rows.values()], summary.generatedAt, !!client.getEarningSummary);
    if (cursors.has(result.nextCursor)) throw new Error("earning_ledger_incomplete");
    cursors.add(result.nextCursor); cursor = result.nextCursor;
  }
  throw new Error("earning_ledger_incomplete");
}