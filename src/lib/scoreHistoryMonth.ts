import type { ScoreChange, ScoreHistory } from './performanceScoreHistory';

/** An opening balance in mid-month is not proof that earlier changes were zero. */
export function hasCompleteScoreMonth(history: ScoreHistory | undefined, start: string) {
  return !!history?.available && history.reconciled && history.history_complete === true && !!history.tracking_start && Date.parse(history.tracking_start) <= Date.parse(`${start}T00:00:00+05:30`);
}

/** Calendar months and grouping are display-only; never reconstruct a score. */
export function istDay(at: string | Date) {
  return new Date(new Date(at).getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
export function scoreMonth(now: Date, lastMonth = false) {
  const day = istDay(now);
  const date = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 - Number(lastMonth), 1));
  const start = date.toISOString().slice(0, 10);
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  return { start, end };
}
export function isNaturalScoreExpiry(entry: ScoreChange) {
  const codes = entry.reason_codes.length ? entry.reason_codes : [entry.reason_code];
  return codes.every(code => ['completed_expired', 'activity_expired', 'incident_expired'].includes(code));
}
/** Exact decimal aggregation of recorded deltas, not the official score calculation. */
export function monthScoreChanges(entries: ScoreChange[], month: { start: string; end: string }) {
  if (new Set(entries.map(e => e.event_id)).size !== entries.length || new Set(entries.map(e => e.sequence)).size !== entries.length) throw new Error('Duplicate history page');
  const selected = entries.filter(e => { const day = istDay(e.server_at); return day >= month.start && day < month.end; });
  selected.sort((a, b) => Date.parse(b.server_at) - Date.parse(a.server_at) || (BigInt(a.sequence) > BigInt(b.sequence) ? -1 : 1));
  const scale = Math.max(0, ...selected.map(e => e.difference.split('.')[1]?.length ?? 0));
  let gained = 0n, lost = 0n;
  const groups = new Map<string, ScoreChange[]>();
  for (const entry of selected) {
    const negative = entry.difference.startsWith('-');
    const [whole, fraction = ''] = entry.difference.replace(/^-/, '').split('.');
    const amount = BigInt(whole + fraction.padEnd(scale, '0'));
    if (negative) lost += amount; else gained += amount;
    const day = istDay(entry.server_at);
    groups.set(day, [...(groups.get(day) ?? []), entry]);
  }
  const format = (n: bigint) => {
    if (!scale) return n.toString();
    const digits = n.toString().padStart(scale + 1, '0');
    return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '');
  };
  return { groups: [...groups.entries()], gained: format(gained), lost: format(lost), count: selected.length };
}