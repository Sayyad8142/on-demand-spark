import '@/i18n/performanceScoreHistoryMessages';
import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, History } from 'lucide-react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkerProfile } from '@/hooks/useWorkerProfile';
import { useWorkerPriority } from '@/hooks/useWorkerPriority';
import { usePriorityScoreV2 } from '@/hooks/usePriorityScoreV2';
import { headlineScore } from '@/lib/priorityScoreV2';
import { useScoreHistoryScreen } from '@/hooks/useScoreHistoryScreen';
import { displayLocale } from '@/i18n/display';
import { hasCompleteScoreMonth, monthScoreChanges, scoreMonth } from '@/lib/scoreHistoryMonth';
import ScoreHistoryEntry from '@/components/profile/ScoreHistoryEntry';

export default function ScoreHistory() {
  const { t } = useTranslation();
  const text = (key: string) => t(`scoreHistory.${key}`);
  const { user } = useAuth();
  const { worker, loading: workerLoading, refetch: refetchProfile } = useWorkerProfile(user?.id);
  const priority = useWorkerPriority(worker?.id);
  const v2 = usePriorityScoreV2(worker?.id);
  const score = headlineScore(priority.isError ? null : priority.data?.score ?? null, v2.data ?? null).score;
  const query = useScoreHistoryScreen(worker?.id);
  const [params, setParams] = useSearchParams();
  const lastMonth = params.get('month') === 'last';
  const month = scoreMonth(new Date(), lastMonth);
  const summary = query.data?.pages[0];
  const result = useMemo(() => {
    try { return monthScoreChanges(query.data?.pages.flatMap(p => p.items) ?? [], { start: month.start, end: month.end }); }
    catch { return null; }
  }, [query.data, month.start, month.end]);
  const offline = query.fetchStatus === 'paused';
  const profileUnavailable = !workerLoading && !worker?.id;
  const changedDuringRead = query.data?.pages.some(p => p.history_revision !== summary?.history_revision || p.history_complete !== summary?.history_complete || p.reconciled !== summary?.reconciled || p.current_score !== summary?.current_score);
  const error = profileUnavailable || offline || query.isError || !result || changedDuringRead || query.data?.pages.some(p => !p.available) && summary?.available;
  const complete = summary?.available && !query.hasNextPage && !query.isFetching && !error;
  const monthComplete = complete && hasCompleteScoreMonth(summary, month.start);
  const navigate = useNavigate();
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let disposed = false;
    let remove: (() => void) | undefined;
    void App.addListener('backButton', () => {
      // An update prompt owns Back while it is visible; never dismiss it here.
      if (!document.querySelector('.worker-update-screen')) navigate('/profile', { replace: true });
    }).then(handle => { if (disposed) void handle.remove(); else remove = () => { void handle.remove(); }; }).catch(() => undefined);
    return () => { disposed = true; remove?.(); };
  }, [navigate]);
  const selectMonth = (last: boolean) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (last) next.set('month', 'last'); else next.delete('month');
    return next;
  }, { replace: true });
  const retry = () => { if (!worker?.id) refetchProfile(); else void query.refetch(); };
  const dateLabel = (day: string, monthOnly = false) => new Date(`${day}T00:00:00+05:30`).toLocaleDateString(displayLocale(), { timeZone: 'Asia/Kolkata', ...(monthOnly ? {} : { day: 'numeric' as const }), month: 'long', year: 'numeric' });

  return <main className="min-h-[100dvh] bg-background text-foreground pb-8" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
    <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm">
      <header className="max-w-xl mx-auto flex items-center gap-2 px-4 py-3">
        <Link to="/profile" replace aria-label={text('back')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Link>
        <h1 className="text-xl font-semibold">{text('title')}</h1>
      </header>
      <div role="tablist" aria-label={text('months')} className="max-w-xl mx-auto flex gap-2 px-5 pb-3">
        {[false, true].map(last => <button key={String(last)} type="button" role="tab" aria-selected={lastMonth === last} aria-controls="score-history-month" id={`score-month-${last ? 'last' : 'this'}`} className={`flex-1 min-h-11 rounded-full px-3 text-sm font-semibold ${lastMonth === last ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`} onClick={() => selectMonth(last)}>{text(last ? 'lastMonth' : 'thisMonth')}</button>)}
      </div>
    </div>
    <div className="max-w-xl mx-auto px-5">
      <section aria-label={text('current')} className="py-5">
        <p className="text-sm text-muted-foreground">{text('current')}</p>
        <p className="text-5xl font-bold tracking-tight tabular-nums mt-2">{score ?? '—'}<span className="text-base font-normal text-muted-foreground ml-2">/ 100</span></p>
      </section>
      <section role="tabpanel" id="score-history-month" aria-labelledby={`score-month-${lastMonth ? 'last' : 'this'}`}>
        <h2 className="text-sm font-medium text-muted-foreground mb-4">{dateLabel(month.start, true)}</h2>
        <dl className="grid grid-cols-2 gap-4 border-b border-border pb-5">
          <div><dt className="text-xs text-muted-foreground">{text('gained')}</dt><dd className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">{complete && (monthComplete || result.gained !== '0') ? `+${result.gained}` : '—'}</dd></div>
          <div><dt className="text-xs text-muted-foreground">{text('lost')}</dt><dd className="text-2xl font-semibold text-destructive mt-1 tabular-nums">{complete && (monthComplete || result.lost !== '0') ? `−${result.lost}` : '—'}</dd></div>
        </dl>
        <p className="text-xs leading-relaxed text-muted-foreground py-4">{text('automatic')}</p>
        {!error && (workerLoading || query.isLoading || query.isFetching) && <p role="status" className="py-4 text-sm text-muted-foreground">{text('loading')}</p>}
        {error && <div role="alert" className="py-4 text-sm"><p>{text(offline || navigator.onLine === false ? 'offline' : 'error')}</p><button type="button" className="min-h-11 text-primary font-semibold" onClick={retry}>{text('retry')}</button></div>}
        {!error && summary?.available === false && <div className="py-6 text-sm text-muted-foreground"><History className="h-7 w-7 mb-3" aria-hidden="true" /><p>{text('unavailable')}</p><button type="button" className="min-h-11 text-primary font-semibold" onClick={retry}>{text('retry')}</button></div>}
        {complete && !monthComplete && <p role="status" className="py-4 text-sm text-muted-foreground">{text(result.count ? 'partial' : 'missingPeriod')}</p>}
        {monthComplete && !result.count && <p className="py-8 text-sm text-muted-foreground">{text('empty')}</p>}
        {summary?.available && result && result.groups.map(([day, entries]) => <section key={day} aria-label={dateLabel(day)} className="mt-3">
          <h3 className="py-3 text-sm font-semibold border-b border-border">{dateLabel(day)}</h3>
          <ul>{entries.map(entry => <ScoreHistoryEntry key={entry.event_id} entry={entry} transaction />)}</ul>
        </section>)}
        {summary?.available && !summary.reconciled && <p className="py-4 text-xs text-muted-foreground">{text('mismatch')}</p>}
      </section>
    </div>
  </main>;
}