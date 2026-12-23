/** Admin Phase 3: persisted paise, own-session read only, no financial instructions. */
export interface EarningSummary {
  all_time_paise: number;
  today_paise: number;
  week_paise: number;
  month_paise: number;
  ledger_revision: number;
  generated_at: string;
}
export class EarningSummaryError extends Error {
  constructor(public code: "missing_reader" | "malformed" | "request_failed") { super(code); }
}
export function parseEarningSummary(raw: unknown): EarningSummary {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new EarningSummaryError("malformed");
  const o = raw as Record<string, unknown>;
  for (const key of ["all_time_paise", "today_paise", "week_paise", "month_paise", "ledger_revision"]) {
    if (!Number.isSafeInteger(o[key]) || (o[key] as number) < 0) throw new EarningSummaryError("malformed");
  }
  if (typeof o.generated_at !== "string" || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(o.generated_at) || !Number.isFinite(Date.parse(o.generated_at))) throw new EarningSummaryError("malformed");
  return { all_time_paise: o.all_time_paise as number, today_paise: o.today_paise as number,
    week_paise: o.week_paise as number, month_paise: o.month_paise as number,
    ledger_revision: o.ledger_revision as number, generated_at: o.generated_at };
}