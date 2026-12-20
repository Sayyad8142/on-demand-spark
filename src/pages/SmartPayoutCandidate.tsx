import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BrowserRouter, useSearchParams } from 'react-router-dom';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n/config';
import { readSmartFixture, scenarios, type Scenario } from '@/lib/smartPayoutFixtures';
import { processingRemaining } from '@/lib/smartPayout';
import { smartText, smartDate, type SmartLanguage, type SmartMessage } from '@/i18n/smartPayoutMessages';
import { PayoutPlanCard, PayoutBalances, BankUpgrade, CompletedPayoutBookings, SmartPaymentHistory } from '@/components/payouts/smart/SmartPayoutViews';
import { SmartSignupPreview } from '@/components/payouts/smart/SmartSignupPreview';
const tabs = ['earnings', 'signup', 'bookings', 'history', 'notifications'] as const;
export function SmartPayoutCandidateScreen() {
  const [params, setParams] = useSearchParams();
  const lang: SmartLanguage = params.get('lang') === 'hi' ? 'hi' : params.get('lang') === 'te' ? 'te' : 'en';
  const scenario = scenarios.includes(params.get('scenario') as Scenario) ? params.get('scenario') as Scenario : 'instant';
  const tab = tabs.includes(params.get('tab') as typeof tabs[number]) ? params.get('tab') as typeof tabs[number] : 'earnings';
  const account = params.get('account') === 'sample-b' ? 'sample-b' : 'sample-a';
  const [failure, setFailure] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [tick, setTick] = useState(0);
  const t = (k: SmartMessage, v?: Record<string,string|number>) => smartText(k, lang, v);
  const choose = (key: string, value: string) => setParams(prev => { const next = new URLSearchParams(prev); next.set(key, value); return next; }, { replace: true });
  useEffect(() => { void i18n.changeLanguage(lang); }, [lang]);
  useEffect(() => {
    const on = () => setOffline(false); const off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  const query = useQuery({ queryKey: ['smart-payout-CANDIDATE', account, scenario, failure], queryFn: async () => ({ data: await readSmartFixture(scenario, account, failure), receivedAt: performance.now() }), enabled: !offline, retry: false, gcTime: 0, staleTime: 0 });
  useEffect(() => { const timer = setInterval(() => setTick(v => v + 1), 1000); return () => clearInterval(timer); }, []);
  const s = query.data?.data;
  const remaining = s ? processingRemaining(s, Math.max(0, performance.now() - query.data!.receivedAt)) : null;
  const refreshed = useRef<string|null>(null);
  const { refetch, isFetching, dataUpdatedAt } = query;
  useEffect(() => {
    if (remaining?.kind === 'refresh' && !offline && !isFetching) {
      const key = `${account}:${scenario}:${dataUpdatedAt}`;
      if (refreshed.current !== key) { refreshed.current = key; void refetch(); }
    }
  }, [tick, remaining?.kind, offline, isFetching, dataUpdatedAt, refetch, account, scenario]);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = NativeApp.addListener('backButton', () => { if (tab !== 'earnings') choose('tab', 'earnings'); else void NativeApp.minimizeApp(); });
    return () => { void listener.then(h => h.remove()); };
  });
  const mins = Math.ceil((remaining?.ms ?? 0) / 60000);
  const messages: SmartMessage[] = ['advance', 'first', 'last', 'upi_daily', 'weeklyLeft', 'upi_weekly', 'soon', 'verified', 'bank_daily', 'paid', 'delayed', 'failed', 'returned'];
  return <main className="min-h-screen bg-background text-foreground pb-8"><div className="mx-auto max-w-md px-4 pt-5 space-y-5">
    <p className="rounded-lg bg-primary/5 px-3 py-2 text-xs font-medium text-primary" role="status">{t('preview')}</p>
    <header className="flex items-center gap-3"><Button variant="ghost" size="icon" aria-label="Back to payout overview" onClick={() => choose('tab', 'earnings')} className="shrink-0"><ArrowLeft className="h-5 w-5" /></Button><h1 className="text-2xl font-semibold">{t('title')}</h1></header>
    <div className="flex gap-2" aria-label="Preview language">{(['en','hi','te'] as const).map(l => <Button key={l} size="sm" variant={l === lang ? 'default' : 'outline'} aria-pressed={l === lang} onClick={() => choose('lang', l)}>{l === 'en' ? 'English' : l === 'hi' ? 'हिन्दी' : 'తెలుగు'}</Button>)}</div>
    <nav className="flex flex-wrap gap-2" aria-label="Payout preview sections">{tabs.map(k => <Button key={k} variant={k === tab ? 'default' : 'outline'} size="sm" className="h-auto min-h-9 whitespace-normal" aria-pressed={k === tab} onClick={() => choose('tab', k)}>{t(k)}</Button>)}</nav>
    {offline ? <div role="alert" className="space-y-3"><p>{t('offline')}</p><Button onClick={() => { if (navigator.onLine) { setOffline(false); void query.refetch(); } }}>{t('retry')}</Button></div> : query.isError ? <div role="alert" className="space-y-3"><p>{t('error')}</p><Button onClick={() => void query.refetch()} disabled={query.isFetching}>{t('retry')}</Button></div> : !s ? <p role="status">{t('loading')}</p> : <div key={`${account}:${tab}`} className="space-y-6">
      {tab === 'earnings' && <><PayoutPlanCard data={s} lang={lang} account={account} /><PayoutBalances data={s} lang={lang} /><section className="border-t border-border pt-5 space-y-2"><h2 className="font-semibold flex items-center gap-2"><RefreshCw className="h-4 w-4 text-primary" />{t('next')}</h2>{remaining?.kind === 'refresh' ? <p role="status">{t('refreshing')}</p> : remaining?.kind === 'countdown' ? <><p className="text-lg font-medium">{smartDate(s.next_processing_at!, lang)}</p><p className="text-sm text-primary">{t('remaining', { d: Math.floor(mins / 1440), h: Math.floor(mins / 60) % 24, m: mins % 60 })}</p></> : <p>{t(s.payment_status === 'scheduled' ? 'noTime' : s.payment_status)}</p>}<p className="text-xs text-muted-foreground">{t('credit')}</p></section><BankUpgrade data={s} lang={lang} onUpgrade={() => choose('tab', 'signup')} /></>}
      {tab === 'signup' && <SmartSignupPreview lang={lang} upiAuthorized={s.upi_collection_authorized} onSkip={() => { setParams(prev => { const next = new URLSearchParams(prev); next.set('scenario', 'missing'); next.set('tab', 'earnings'); return next; }, { replace: true }); }} />}
      {tab === 'bookings' && <CompletedPayoutBookings data={s} lang={lang} />}
      {tab === 'history' && <SmartPaymentHistory data={s} lang={lang} />}
      {tab === 'notifications' && <section className="space-y-4"><h2 className="text-xl font-semibold">{t('notifications')}</h2><p className="text-sm text-muted-foreground">{t('notice')}</p>{messages.map(k => <p key={k} className="border-b border-border pb-3 text-sm">{t(k, { n: 2 })}</p>)}</section>}
    </div>}
    <details className="border-t border-border pt-4"><summary className="text-xs text-muted-foreground cursor-pointer">Test controls · Not worker-facing</summary><div className="space-y-3 pt-4"><div className="flex flex-wrap gap-2">{scenarios.map(x => <Button key={x} size="sm" variant={x === scenario ? 'default' : 'outline'} onClick={() => choose('scenario', x)}>{x}</Button>)}</div><Button variant="outline" onClick={() => { setFailure(false); choose('account', account === 'sample-a' ? 'sample-b' : 'sample-a'); }}>Switch sample account</Button><p data-testid="sample-account" className="text-xs">{account}</p><Button variant="outline" onClick={() => setFailure(v => !v)}>{failure ? 'Restore sample service' : 'Simulate network failure'}</Button></div></details>
  </div></main>;
}
export default function SmartPayoutCandidate() { return <BrowserRouter><SmartPayoutCandidateScreen /></BrowserRouter>; }
