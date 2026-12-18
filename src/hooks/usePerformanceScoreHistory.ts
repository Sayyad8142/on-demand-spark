import { useInfiniteQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { parseScoreHistory } from '@/lib/performanceScoreHistory';
import { captureStartupScope, assertStartupScope } from '@/lib/startupSession';
/** Profile/tap-only, account-keyed bounded reads; no polling or worker ID sent. */
export function usePerformanceScoreHistory(workerId:string|null|undefined,limit=3,direction='all',days:number|null=null) {
 const { user }=useAuth();
 return useInfiniteQuery({
  queryKey:['performance-score-history',user?.id,workerId,limit,direction,days], enabled:!!user?.id && !!workerId,
  initialPageParam:null as string|null,
  queryFn:async({pageParam,signal})=>{
   const scope=captureStartupScope(user?.id),controller=new AbortController(),abort=()=>controller.abort();
   signal.addEventListener('abort',abort,{once:true});scope.signal.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(abort,6000);
   try {
    assertStartupScope(scope);
    const rpc=supabase.rpc.bind(supabase) as unknown as (name:string,args:Record<string,unknown>)=>{abortSignal(s:AbortSignal):PromiseLike<{data:unknown;error:{code?:string}|null}>};
    const {data,error}=await rpc('get_my_performance_score_history',{p_limit:limit,p_before:pageParam,p_direction:direction,p_days:days}).abortSignal(controller.signal);
    assertStartupScope(scope);
    if(controller.signal.aborted) throw new Error('Score history timed out');
    if(error){if(['PGRST202','42883'].includes(error.code??''))return parseScoreHistory({contract_version:1,available:false});throw new Error('Could not load score history');}
    const page = parseScoreHistory(data);
    if (page.next_cursor && (!page.items.length || BigInt(page.next_cursor) >= BigInt(page.items[page.items.length-1].sequence) + 1n || pageParam && BigInt(page.next_cursor) >= BigInt(pageParam))) throw new Error('Invalid history cursor');
    if (pageParam && page.items.some(item => BigInt(item.sequence) >= BigInt(pageParam))) throw new Error('Invalid history page');
    return page;
   }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);scope.signal.removeEventListener('abort',abort);}
  },getNextPageParam:page=>page.next_cursor??undefined,staleTime:30_000,retry:false,refetchInterval:false,refetchOnWindowFocus:false,
 });
}
