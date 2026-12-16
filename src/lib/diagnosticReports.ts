/** Own-account, finite transport queue. Original observations are never recreated on reconnect. */
export interface QueuedDiagnosticReport { key: string; account: string; observedAt: number; attempts: number; body: Record<string, unknown> }
const KEY = 'worker_offer_reports_v1';
const MAX_AGE = 24 * 60 * 60 * 1000;
let epoch = 0;
let flushing = false;
export function queuedReports(): QueuedDiagnosticReport[] {
  try { const q = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(q) ? q.filter(e => e && typeof e.account === 'string' && e.body && e.attempts < 5 && Date.now() - e.observedAt >= 0 && Date.now() - e.observedAt < MAX_AGE).slice(-20) : []; } catch { return []; }
}
function write(q: QueuedDiagnosticReport[]) { try { localStorage.setItem(KEY, JSON.stringify(q.slice(-20))); } catch { /* telemetry never blocks work */ } }
export function queueReport(report: Omit<QueuedDiagnosticReport, 'attempts'>) {
  const q = queuedReports();
  // Preserve the first observation through duplicate receives and network retries.
  if (!q.some(e => e.key === report.key && e.account === report.account)) write([...q, { ...report, attempts: 0 }]);
}
export async function flushReports(account: string, send: (body: Record<string, unknown>) => Promise<'ok' | 'retry' | 'drop'>) {
  if (flushing) return;
  const started = epoch;
  flushing = true;
  try {
    // Never upload a prior account's evidence using this account's session.
    write(queuedReports().filter(e => e.account === account));
    for (const entry of queuedReports().slice(0, 5)) {
      if (started !== epoch) return;
      let result: 'ok' | 'retry' | 'drop' = 'retry';
      try { result = await send(entry.body); } catch { /* keep original */ }
      if (started !== epoch) return;
      write(queuedReports().flatMap(e => e.key !== entry.key ? [e] : result === 'retry' ? [{ ...e, attempts: e.attempts + 1 }] : []));
    }
  } finally { flushing = false; }
}
export function clearReports() { epoch++; try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
