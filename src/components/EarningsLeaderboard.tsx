import '@/i18n/earningsLeaderboardMessages';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { displayText, displayLocale, useWorkerLanguage } from '@/i18n/display';
import { EARNINGS_PERIODS, parseEarningsBoard, rankEarners, type EarningsWorker, type EarningsPeriod } from '@/lib/earningsLeaderboard';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Star } from 'lucide-react';
import { assertOnline, boundedRead } from '@/lib/requestTimeout';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export default function EarningsLeaderboard() {
  useWorkerLanguage();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get('earningsPeriod');
  const period: EarningsPeriod = EARNINGS_PERIODS.includes(requested as EarningsPeriod) ? requested as EarningsPeriod : 'today';
  const query = useQuery({
    queryKey:['community-earnings-board',user?.id], enabled:!!user?.id,
    queryFn:async ({signal}) => {
      assertOnline();
      const { data,error } = await boundedRead(s => supabase.rpc('get_my_community_earnings_board' as never).abortSignal(s),signal);
      if (error) throw new Error('Earnings unavailable');
      return parseEarningsBoard(data);
    }, staleTime:10_000, refetchOnMount:'always', refetchInterval:15_000, refetchIntervalInBackground:false,
    refetchOnWindowFocus:true, refetchOnReconnect:true, retry:0, networkMode:'always',
  });
  useEffect(() => {
    if (!user) return;
    const refresh = () => { void query.refetch(); };
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('bookingCompleted',refresh);
    let disposed = false;
    let native: {remove:()=>Promise<void>} | undefined;
    if (Capacitor.isNativePlatform()) void App.addListener('appStateChange',({isActive}) => { if (isActive) refresh(); })
      .then(handle => { if (disposed) void handle.remove(); else native=handle; }).catch(() => {});
    return () => { disposed=true; document.removeEventListener('visibilitychange',visible);
      window.removeEventListener('bookingCompleted',refresh); void native?.remove(); };
  },[query.refetch,user?.id]);
  const ranked = !query.isError ? rankEarners(query.data?.workers ?? [],period) : [];
  const me = ranked.find(w => w.isMe);
  const labels = {today:'Today', week:'Weekly', month:'Monthly'};
  return <div className="space-y-3">
    <div role="group" aria-label={displayText('Earnings period')} className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
      {EARNINGS_PERIODS.map(p => <Button key={p} variant="ghost" aria-pressed={p===period}
        className={`h-auto min-h-10 min-w-0 whitespace-normal break-words px-1 text-xs ${p===period ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground shadow-sm' : 'text-muted-foreground'}`}
        onClick={() => setParams(previous => { const next = new URLSearchParams(previous); next.set('earningsPeriod',p); return next; }, {replace:true})}>
        {displayText(labels[p])}</Button>)}
    </div>
    <p className="text-[11px] text-muted-foreground">{displayText('Earnings ranking uses completed bookings in IST. Equal earnings share a rank.')}</p>
    {query.isPending && user ? <Skeleton className="h-40 rounded-xl" /> : query.isError || !user ?
      <div role="status" className="text-center p-5 space-y-2"><p className="text-sm text-muted-foreground">{displayText('Earnings are unavailable. Please retry.')}</p><Button variant="outline" onClick={() => void query.refetch()}>{displayText('Retry')}</Button></div> : <>
      {me && <Card aria-label={displayText('YOU')} className="border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-background p-3 space-y-3">
        <div className="text-sm font-bold text-primary">{me.earningsRank ? <>{displayText('Earnings rank — #')}{me.earningsRank}</> : displayText('Not ranked')}</div>
        <Identity worker={me} /><Amounts worker={me} />
      </Card>}
      {!ranked.length && <p role="status" className="text-sm text-muted-foreground p-4 text-center">{displayText('No workers in your community.')}</p>}
      {ranked.map(w => <Card key={w.id} aria-label={w.full_name} className={`p-3 space-y-2 ${w.isMe ? 'border-primary/30 bg-primary/5' : ''}`}>
        <div className="flex items-center gap-2"><span className="w-8 shrink-0 text-center font-bold text-sm" aria-label={w.earningsRank ? `#${w.earningsRank}` : displayText('Not ranked')}>{w.medal ?? (w.earningsRank ? `#${w.earningsRank}` : '—')}</span><Identity worker={w} /></div>
        <Amounts worker={w} />
      </Card>)}
    </>}
  </div>;
}
function Identity({worker:w}:{worker:EarningsWorker}) {
  const badges: Record<string,{icon:string;style:string}> = {
    Elite:{icon:'🏆',style:'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'},
    Pro:{icon:'⭐',style:'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400'},
    Rising:{icon:'🔥',style:'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400'},
    Standard:{icon:'⚡',style:'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400'},
  };
  const badge=badges[w.level];
  return <div className="flex items-center gap-2 min-w-0 flex-1">
    <div className="w-10 h-10 rounded-full bg-primary/10 shrink-0 overflow-hidden flex items-center justify-center font-bold">
      {w.photo_url ? <img src={w.photo_url} alt={w.full_name} className="w-full h-full object-cover" /> : w.full_name[0]}
    </div>
    <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1"><span className="text-sm font-bold break-words [overflow-wrap:anywhere]">{w.full_name}</span>{w.isMe && <span className="text-[9px] text-primary font-bold">{displayText('YOU')}</span>}
      <span className={`text-[9px] rounded-md px-1.5 py-0.5 font-semibold ${badge.style}`}>{badge.icon} {displayText(w.level)}</span></div>
      <div className="flex items-center gap-1 text-xs"><Star className="w-3 h-3 fill-amber-400 text-amber-400" />{w.reviewCount>0 && w.reviewAverage!==null ? w.reviewAverage.toFixed(1) : '—'}</div>
    </div>
  </div>;
}
function Amounts({worker:w}:{worker:EarningsWorker}) {
  const amounts = [['Today',w.earningsToday],['This Week',w.earningsWeek],['This Month',w.earningsMonth]] as const;
  return <div className="space-y-2">
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-background/70 py-2">
      {amounts.map(([label,n]) => <div key={label} className="min-w-0 text-center px-0.5"><p className="text-[10px] leading-4 text-muted-foreground break-words">{displayText(label)}</p>
        <p className="text-xs sm:text-sm font-bold text-green-600 [overflow-wrap:anywhere]">₹{n.toLocaleString(displayLocale(),{maximumFractionDigits:2})}</p></div>)}
    </div><p className="text-[11px] text-muted-foreground">{displayText('Jobs Completed Today')}: <span className="font-bold text-foreground">{w.jobsToday}</span></p>
  </div>;
}