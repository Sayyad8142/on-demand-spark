import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { usePerformanceScoreHistory } from '@/hooks/usePerformanceScoreHistory';
import ScoreHistoryEntry from './ScoreHistoryEntry';
export default function ScoreHistoryPanel({workerId}:{workerId:string}) {
 const {t}=useTranslation();const text=(k:string)=>t(`scoreHistory.${k}`);
 const [params,setParams]=useSearchParams();const direction=['earned','deducted'].includes(params.get('scoreDirection')??'')?params.get('scoreDirection')!:'all';
 const days=['7','30'].includes(params.get('scoreDays')??'')?Number(params.get('scoreDays')):null;
 const q=usePerformanceScoreHistory(workerId,20,direction,days);const summary=q.data?.pages[0];const entries=q.data?.pages.flatMap(p=>p.items)??[];
 const filter=(key:string,value:string)=>setParams(prev=>{const next=new URLSearchParams(prev);if(value)next.set(key,value);else next.delete(key);return next;},{replace:true});
 return <div className="space-y-4">
  <div className="grid grid-cols-2 gap-2 text-xs"><label>{text('direction')}<select aria-label={text('direction')} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-2" value={direction} onChange={e=>filter('scoreDirection',e.target.value)}>{['all','earned','deducted'].map(k=><option key={k} value={k}>{text(k)}</option>)}</select></label><label>{text('period')}<select aria-label={text('period')} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-2" value={days??''} onChange={e=>filter('scoreDays',e.target.value)}><option value="">{text('anytime')}</option><option value="7">{text('seven')}</option><option value="30">{text('thirty')}</option></select></label></div>
  <p className="rounded-lg bg-primary/5 p-3 text-xs text-muted-foreground">{text('automatic')}</p>
  {q.isLoading && <p role="status" className="text-sm">{text('loading')}</p>}
  {q.isError && <div role="alert" className="text-sm"><p>{text('error')}</p><button className="min-h-11 text-primary font-semibold" onClick={()=>void q.refetch()}>{text('retry')}</button></div>}
  {summary?.available===false && <p className="text-sm text-muted-foreground">{text('unavailable')}</p>}
  {summary?.available && <><div className="rounded-lg bg-muted/50 p-3 text-xs"><p>{text('opening')}: <b>{summary.opening_score??'—'}</b></p><p className="mt-1 text-muted-foreground">{text('balance')}</p><p className={`mt-2 ${summary.reconciled?'text-muted-foreground':'text-destructive'}`}>{text(summary.reconciled?'reconciliation':'mismatch')}</p></div>
  {!q.isError && !entries.length && <p className="text-sm text-muted-foreground">{text('empty')}</p>}
  <ul className="space-y-3">{entries.map(entry=><ScoreHistoryEntry key={entry.event_id} entry={entry}/>)}</ul>
  {q.hasNextPage && <button className="w-full min-h-11 rounded-lg border border-primary text-primary font-semibold text-sm disabled:opacity-50" disabled={q.isFetchingNextPage} onClick={()=>void q.fetchNextPage()}>{text(q.isFetchingNextPage?'loading':'more')}</button>}</>}
 </div>;
}
