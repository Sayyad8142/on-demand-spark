// Read-only ranking. No scoring, dispatch, payout or commission calculations.
export const EARNINGS_PERIODS = ['today', 'week', 'month'] as const;
export type EarningsPeriod = typeof EARNINGS_PERIODS[number];
export type EarningsWorker = {
  id: string; full_name: string; photo_url: string | null; isMe: boolean;
  level: string; reviewCount: number; reviewAverage: number | null; jobsToday: number;
  earningsToday: number; earningsWeek: number; earningsMonth: number;
};
export function earningsAmount(w: EarningsWorker, period: EarningsPeriod): number {
  return w[period === 'today' ? 'earningsToday' : period === 'week' ? 'earningsWeek' : 'earningsMonth'];
}
export function rankEarners(workers: EarningsWorker[], period: EarningsPeriod) {
  const sorted = [...workers].sort((a,b) => earningsAmount(b,period)-earningsAmount(a,period) || a.id.localeCompare(b.id));
  let rank = 0;
  return sorted.map((w,i) => {
    const amount = earningsAmount(w,period);
    if (i === 0 || amount !== earningsAmount(sorted[i-1],period)) rank = i+1;
    return { ...w, earningsRank: amount > 0 ? rank : null,
      medal: amount > 0 && rank <= 3 ? ['🥇','🥈','🥉'][rank-1] : null };
  });
}
export function parseEarningsBoard(value: unknown): { workers: EarningsWorker[]; updatedAt: string } {
  const v = value as Record<string, unknown>;
  if (!v || v.version !== 1 || !Array.isArray(v.workers) || typeof v.updatedAt !== 'string' || !Number.isFinite(Date.parse(v.updatedAt))) throw new Error('Invalid earnings board');
  const ids = new Set<string>();
  let own = 0;
  const workers = v.workers.map((raw): EarningsWorker => {
    const w = raw as EarningsWorker;
    if (!w || typeof w.id !== 'string' || !w.id || ids.has(w.id) || typeof w.full_name !== 'string' || typeof w.isMe !== 'boolean'
      || !(w.photo_url === null || typeof w.photo_url === 'string')
      || !['Elite','Pro','Rising','Standard'].includes(w.level)
      || !Number.isSafeInteger(w.jobsToday) || w.jobsToday < 0 || !Number.isSafeInteger(w.reviewCount) || w.reviewCount < 0
      || !(w.reviewAverage === null || (typeof w.reviewAverage === 'number' && Number.isFinite(w.reviewAverage) && w.reviewAverage >= 0 && w.reviewAverage <= 5))
      || [w.earningsToday,w.earningsWeek,w.earningsMonth].some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > Number.MAX_SAFE_INTEGER)) throw new Error('Invalid earnings worker');
    ids.add(w.id); if (w.isMe) own++;
    // Project only public card fields; never retain additional financial records.
    return { id:w.id, full_name:w.full_name, photo_url:w.photo_url, isMe:w.isMe, level:w.level,
      jobsToday:w.jobsToday, reviewCount:w.reviewCount, reviewAverage:w.reviewAverage,
      earningsToday:w.earningsToday, earningsWeek:w.earningsWeek, earningsMonth:w.earningsMonth };
  });
  if (own > 1) throw new Error('Invalid own worker');
  return { workers, updatedAt:v.updatedAt };
}