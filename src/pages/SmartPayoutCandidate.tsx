import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BrowserRouter, useSearchParams } from 'react-router-dom';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n/config';
import { readSmartContractFixture, scenarios, fixtureName, type Scenario } from '@/lib/smartPayoutFixtures';
import { processingRemaining } from '@/lib/smartPayout';
import { smartText, type SmartLanguage, type SmartMessage } from '@/i18n/smartPayoutMessages';
import { SmartNextSettlement, PayoutPlanCard, PayoutBalances, BankUpgrade, CompletedPayoutBookings, SmartPaymentHistory } from '@/components/payouts/smart/SmartPayoutViews';
import { SmartSignupPreview } from '@/components/payouts/smart/SmartSignupPreview';
const tabs = ['earnings', 'signup', 'bookings', 'history', 'notifications'] as const;
export function SmartPayoutCandidateScreen() {
  const [params, setParams] = useSearchParams();
  const lang: SmartLanguage = params.get('lang') === 'hi' ? 'hi' : params.get('lang') === 'te' ? 'te' : 'en';
  const requested = fixtureName(params.get('scenario') ?? 'completed-1');
  const scenario = scenarios.includes(requested) ? requested as Scenario : 'completed-1';
  const tab = tabs.includes(params.get('tab') as typeof tabs[number]) ? params.get('tab') as typeof tabs[number] : 'earnings';
  const account = params.get('account') === 'sample-b' ? 'sample-b' : 'sample-a';
  const [failure, setFailure] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [tick, setTick] = useState(0);
  const t = (k: SmartMessage, v?: Record<string,string|number>) => smartText(k, lang, v);
  const choose = (key: string, value: string) => setParams(prev => { const next = new URLSearchParams(prev); next.set(key, value); if (key === 'scenario' || key === 'account') next.delete('page'); return next; }, { replace: true });
  useEffect(() => { void i18n.changeLanguage(lang); }, [lang]);
  useEffect(() => {
    const on = () => setOffline(false); const off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  const query = useQuery({ queryKey: ['smart-payout-CANDIDATE', account, scenario, failure], queryFn: async () => { const receivedAt=performance.now(); return { result: await readSmartContractFixture(scenario, account, failure, receivedAt), receivedAt }; }, enabled: !offline, retry: false, gcTime: 0, staleTime: 0 });
  useEffect(() => { const timer = setInterval(() => setTick(v => v + 1), 1000); return () => clearInterval(timer); }, []);
  const result = query.data?.result;
  const s = result && result.kind !== 'fallback' ? result.data : undefined;
  const elapsedMs = (result?.kind === 'preview' ? result.fixtureElapsedMs : 0) + Math.max(0, performance.now() - (query.data?.receivedAt ?? performance.now()));
  const remaining = s ? processingRemaining(s, elapsedMs) : null;
  const refreshed = useRef<string|null>(null);
  const { refetch, isFetching, dataUpdatedAt } = query;
  useEffect(() => {
    if (remaining?.kind === 'refresh' && !offline && !isFetching) {
      const key = `${account}:${scenario}:${s?.revision}`;
      if (refreshed.current !== key) { refreshed.current = key; void refetch(); }
    }
  }, [tick, remaining?.kind, offline, isFetching, dataUpdatedAt, refetch, account, scenario, s?.revision]);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = NativeApp.addListener('backButton', () => { if (tab !== 'earnings') choose('tab', 'earnings'); else void NativeApp.minimizeApp(); });
    return () => { void listener.then(h => h.remove()); };
  });

  return <main className="min-h-screen bg-background text-foreground pb-8"><div className="mx-auto max-w-md px-4 pt-5 space-y-5">
    <p className="rounded-lg bg-primary/5 px-3 py-2 text-xs font-medium text-primary" role="status">{t('preview')}</p>
    {s && <p className="text-xs text-muted-foreground" data-testid="contract-authorization">{t('authorizations', { f: String(s.feature_authorized), c: String(s.upi_collection_authorized), e: String(s.upi_execution_authorized) })}</p>}
    <header className="flex items-center gap-3"><Button variant="ghost" size="icon" aria-label="Back to payout overview" onClick={() => choose('tab', 'earnings')} className="shrink-0"><ArrowLeft className="h-5 w-5" /></Button><h1 className="text-2xl font-semibold">{t('title')}</h1></header>
    <div className="flex gap-2" aria-label="Preview language">{(['en','hi','te'] as const).map(l => <Button key={l} size="sm" variant={l === lang ? 'default' : 'outline'} aria-pressed={l === lang} onClick={() => choose('lang', l)}>{l === 'en' ? 'English' : l === 'hi' ? 'हिन्दी' : 'తెలుగు'}</Button>)}</div>
    <nav className="flex flex-wrap gap-2" aria-label="Payout preview sections">{tabs.map(k => <Button key={k} variant={k === tab ? 'default' : 'outline'} size="sm" className="h-auto min-h-9 whitespace-normal" aria-pressed={k === tab} onClick={() => choose('tab', k)}>{t(k)}</Button>)}</nav>
    {offline ? <div role="alert" className="space-y-3"><p>{t('offline')}</p><Button onClick={() => { if (navigator.onLine) { setOffline(false); void query.refetch(); } }}>{t('retry')}</Button></div> : query.isError ? <div role="alert" className="space-y-3"><p>{t('error')}</p><Button onClick={() => void query.refetch()} disabled={query.isFetching}>{t('retry')}</Button></div> : result?.kind === 'fallback' ? <section role="status" className="space-y-3"><p>{t('fallback')}</p><p className="text-xs text-muted-foreground">{result.reason}</p><Button onClick={()=>void query.refetch()}>{t('retry')}</Button></section> : !s ? <p role="status">{t('loading')}</p> : <div key={`${account}:${tab}`} className="space-y-6">
      {tab === 'earnings' && <><PayoutPlanCard data={s} lang={lang} account={account} /><PayoutBalances data={s} lang={lang} /><SmartNextSettlement data={s} lang={lang} elapsedMs={elapsedMs} remaining={remaining!} /><BankUpgrade data={s} lang={lang} onUpgrade={() => choose('tab', 'signup')} /></>}
      {tab === 'signup' && <SmartSignupPreview lang={lang} upiAuthorized={s.upi_collection_authorized} onSkip={() => { setParams(prev => { const next = new URLSearchParams(prev); next.set('scenario', 'missing'); next.set('tab', 'earnings'); return next; }, { replace: true }); }} />}
      {tab === 'bookings' && <CompletedPayoutBookings data={s} lang={lang} />}
      {tab === 'history' && <SmartPaymentHistory data={s} lang={lang} />}
      {(tab === 'bookings' && s.pagination.bookings_next || tab === 'history' && s.pagination.payments_next) && <p role="status">{t('fixturePageOnly')}</p>}
      {tab === 'notifications' && <section className="space-y-4"><h2 className="text-xl font-semibold">{t('notifications')}</h2><p>{t('notificationsMissing')}</p></section>}
    </div>}
    <details className="border-t border-border pt-4"><summary className="text-xs text-muted-foreground cursor-pointer">Test controls · Not worker-facing</summary><div className="space-y-3 pt-4"><div className="flex flex-wrap gap-2">{scenarios.map(x => <Button key={x} size="sm" variant={x === scenario ? 'default' : 'outline'} onClick={() => choose('scenario', x)}>{x}</Button>)}</div><Button variant="outline" onClick={() => { setFailure(false); choose('account', account === 'sample-a' ? 'sample-b' : 'sample-a'); }}>Switch sample account</Button><p data-testid="sample-account" className="text-xs">{account}</p><Button variant="outline" onClick={() => setFailure(v => !v)}>{failure ? 'Restore sample service' : 'Simulate network failure'}</Button></div></details>
  </div></main>;
}
export default function SmartPayoutCandidate() { return <BrowserRouter><SmartPayoutCandidateScreen /></BrowserRouter>; }
