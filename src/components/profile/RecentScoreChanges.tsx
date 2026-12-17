import '@/i18n/performanceScoreHistoryMessages';
import { Suspense, useState, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { usePerformanceScoreHistory } from '@/hooks/usePerformanceScoreHistory';
import { lazyPage } from '@/lib/lazyPage';
import ScoreHistoryEntry from './ScoreHistoryEntry';
const FullHistory=lazyPage(()=>import('./ScoreHistoryPanel'));
export default function RecentScoreChanges({workerId,score}:{workerId:string|null|undefined;score:number|null}) {
 const {t}=useTranslation();const text=(k:string)=>t(`scoreHistory.${k}`);
 const q=usePerformanceScoreHistory(workerId);const summary=q.data?.pages[0];const [open,setOpen]=useState(false);const [,setParams]=useSearchParams();
 const client=useQueryClient();const {user}=useAuth();const previous=useRef(score);
 useEffect(()=>{
  if(previous.current!==null && score!==null && previous.current!==score && user?.id && workerId)
   void client.invalidateQueries({queryKey:['performance-score-history',user.id,workerId]});
  previous.current=score;
 },[score,user?.id,workerId,client]);
 const toggle=(value:boolean)=>{setOpen(value);if(!value)setParams(prev=>{const p=new URLSearchParams(prev);p.delete('scoreDirection');p.delete('scoreDays');return p;},{replace:true});};
 return <section className="border-t border-border pt-4 space-y-3" aria-label={text('recent')}>
  <h3 className="font-semibold text-sm">{text('recent')}</h3>
  {q.isLoading && <p role="status" className="text-xs text-muted-foreground">{text('loading')}</p>}
  {q.isError && <div role="alert" className="text-xs"><p>{text('error')}</p><button className="min-h-11 text-primary" onClick={()=>void q.refetch()}>{text('retry')}</button></div>}
  {(!workerId || summary?.available===false) && <p className="text-xs text-muted-foreground">{text('unavailable')}</p>}
  {summary?.available && <>{!q.isError && !summary.items.length && <p className="text-xs text-muted-foreground">{text('empty')}</p>}<ul className="space-y-2">{summary.items.slice(0,3).map(entry=><ScoreHistoryEntry key={entry.event_id} entry={entry} compact/>)}</ul></>}
  <button type="button" disabled={!workerId} className="w-full min-h-11 rounded-lg border border-primary text-sm font-semibold text-primary disabled:opacity-50" onClick={()=>toggle(true)}>{text('full')}</button>
  <Dialog open={open} onOpenChange={toggle}><DialogContent className="max-h-[90dvh] w-[calc(100%_-_1.5rem)] overflow-y-auto rounded-2xl p-4 sm:p-6 [&>button]:hidden" aria-label={text('title')}><DialogHeader><DialogTitle>{text('title')}</DialogTitle><DialogDescription>{text('automatic')}</DialogDescription></DialogHeader>
   {open && workerId && <Suspense fallback={<p role="status">{text('loading')}</p>}><FullHistory key={workerId} workerId={workerId}/></Suspense>}
   <div><DialogClose asChild><button type="button" className="min-h-11 w-full rounded-lg bg-primary text-primary-foreground font-semibold">{text('close')}</button></DialogClose></div>
  </DialogContent></Dialog>
 </section>;
}
