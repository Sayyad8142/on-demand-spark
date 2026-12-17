import { describe,it,expect,vi,beforeEach } from 'vitest';
import { renderHook,waitFor,act } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { usePerformanceScoreHistory } from '../usePerformanceScoreHistory';
import { setStartupAccount,invalidateStartupAccount } from '@/lib/startupSession';
const state=vi.hoisted(()=>({user:'user-a',rpc:vi.fn()}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:state.user?{id:state.user}:null})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:state.rpc}}));
const answer={contract_version:1,available:true,items:[],next_cursor:null,opening_score:'0',current_score:'0',total_difference:'0',reconciled:true};
function wrapper({children}:{children:React.ReactNode}){return <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>{children}</QueryClientProvider>;}
beforeEach(()=>{state.user='user-a';setStartupAccount(state.user);state.rpc.mockReset();state.rpc.mockReturnValue({abortSignal:()=>Promise.resolve({data:answer,error:null})});});
describe('profile score history request safety',()=>{
 it('reads only on enabled Profile, without worker id, polling or score writes',async()=>{state.rpc.mockImplementation(function(this:{rpc:unknown}){if(!this?.rpc)throw new Error('Unbound RPC');return {abortSignal:()=>Promise.resolve({data:answer,error:null})};});const q=renderHook(()=>usePerformanceScoreHistory('worker-a'),{wrapper});await waitFor(()=>expect(q.result.current.isSuccess).toBe(true));expect(state.rpc).toHaveBeenCalledWith('get_my_performance_score_history',{p_limit:3,p_before:null,p_direction:'all',p_days:null});expect(state.rpc).toHaveBeenCalledTimes(1);});
 it('disabled guests never request fabricated history',async()=>{const q=renderHook(()=>usePerformanceScoreHistory(null),{wrapper});expect(q.result.current.fetchStatus).toBe('idle');expect(state.rpc).not.toHaveBeenCalled();});
 it('missing migration is explicitly unavailable; server failures do not retry',async()=>{state.rpc.mockReturnValue({abortSignal:()=>Promise.resolve({data:null,error:{code:'PGRST202'}})});const q=renderHook(()=>usePerformanceScoreHistory('worker-a'),{wrapper});await waitFor(()=>expect(q.result.current.data?.pages[0].available).toBe(false));expect(state.rpc).toHaveBeenCalledTimes(1);});
 it('late responses after logout cannot populate the old history',async()=>{let resolve:(v:{data:typeof answer;error:null})=>void=()=>{};let signal:AbortSignal|undefined;state.rpc.mockReturnValue({abortSignal:(s:AbortSignal)=>{signal=s;return new Promise(r=>resolve=r);}});const q=renderHook(()=>usePerformanceScoreHistory('worker-a'),{wrapper});await waitFor(()=>expect(state.rpc).toHaveBeenCalledOnce());act(()=>invalidateStartupAccount());expect(signal?.aborted).toBe(true);await act(async()=>resolve({data:answer,error:null}));await waitFor(()=>expect(q.result.current.isError).toBe(true));expect(q.result.current.data).toBeUndefined();});
 it('changing account during a request rejects the old result',async()=>{let resolve:(v:{data:typeof answer;error:null})=>void=()=>{};state.rpc.mockReturnValue({abortSignal:()=>new Promise(r=>resolve=r)});const q=renderHook(()=>usePerformanceScoreHistory('worker-a'),{wrapper});await waitFor(()=>expect(state.rpc).toHaveBeenCalledOnce());act(()=>{setStartupAccount('user-b');});await act(async()=>resolve({data:answer,error:null}));await waitFor(()=>expect(q.result.current.isError).toBe(true));expect(q.result.current.data).toBeUndefined();});
});
