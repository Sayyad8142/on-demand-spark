import '@/i18n/performanceScoreHistoryMessages';
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { usePerformanceScoreHistory } from '@/hooks/usePerformanceScoreHistory';
import ScoreHistoryEntry from './ScoreHistoryEntry';
export default function RecentScoreChanges({workerId,score}:{workerId:string|null|undefined;score:number|null}) {
 const {t}=useTranslation();const text=(k:string)=>t(`scoreHistory.${k}`);
 const q=usePerformanceScoreHistory(workerId);const summary=q.data?.pages[0];
 const client=useQueryClient();const {user}=useAuth();const previous=useRef(score);
 useEffect(()=>{
  if(previous.current!==null && score!==null && previous.current!==score && user?.id && workerId)
   void client.invalidateQueries({queryKey:['performance-score-history',user.id,workerId]});
  previous.current=score;
 },[score,user?.id,workerId,client]);
 return <section className="border-t border-border pt-4 space-y-3" aria-label={text('recent')}>
  <h3 className="font-semibold text-sm">{text('recent')}</h3>
  {q.isLoading && <p role="status" className="text-xs text-muted-foreground">{text('loading')}</p>}
  {q.isError && <div role="alert" className="text-xs"><p>{text('error')}</p><button className="min-h-11 text-primary" onClick={()=>void q.refetch()}>{text('retry')}</button></div>}
  {(!workerId || summary?.available===false) && <p className="text-xs text-muted-foreground">{text('unavailable')}</p>}
  {summary?.available && <>{!q.isError && !summary.items.length && <p className="text-xs text-muted-foreground">{text('empty')}</p>}<ul className="space-y-2">{summary.items.slice(0,3).map(entry=><ScoreHistoryEntry key={entry.event_id} entry={entry} compact/>)}</ul></>}
  {workerId && <Link to="/score-history" className="flex items-center justify-center w-full min-h-11 rounded-lg border border-primary text-sm font-semibold text-primary">{text('full')}</Link>}
 </section>;
}
