import { beforeEach, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
const h=vi.hoisted(()=>({ channels:vi.fn(), remove:vi.fn(), callback:null as null|((p:{old:Record<string,unknown>;new:Record<string,unknown>})=>void) }));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>false}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{channel:()=>{h.channels();const c={on:(_:string,_f:unknown,cb:typeof h.callback)=>{h.callback=cb;return c;},subscribe:()=>c};return c;},removeChannel:h.remove}}));
import {retainWorkerDisplayRefresh} from '../workerDisplayRefresh';
beforeEach(()=>vi.clearAllMocks());
it('two observers share one channel, retaining it until the last leaves',()=>{
 const c=new QueryClient();const a=retainWorkerDisplayRefresh(c,'w'),b=retainWorkerDisplayRefresh(c,'w');expect(h.channels).toHaveBeenCalledOnce();a();expect(h.remove).not.toHaveBeenCalled();b();expect(h.remove).toHaveBeenCalledOnce();
});
it('heartbeat-only changes do not refetch scores or customer ratings',()=>{
 const c=new QueryClient();const invalidate=vi.spyOn(c,'invalidateQueries');const stop=retainWorkerDisplayRefresh(c,'w');
 const old={priority_score:70,score_reason:'same',rating:4,total_ratings:8,last_seen_at:'old'};h.callback?.({old,new:{...old,last_seen_at:'new'}});expect(invalidate).not.toHaveBeenCalled();
 h.callback?.({old,new:{...old,priority_score:65}});expect(invalidate).toHaveBeenCalledTimes(2);expect(invalidate).toHaveBeenCalledWith({queryKey:['worker-priority','w'],refetchType:'active'});stop();
});
it('missing old replica fields trigger conservative authoritative refresh',()=>{
 const c=new QueryClient();const invalidate=vi.spyOn(c,'invalidateQueries');const stop=retainWorkerDisplayRefresh(c,'w');h.callback?.({old:{},new:{rating:5}});expect(invalidate).toHaveBeenCalledTimes(4);stop();
});

it('default replica identity still suppresses repeated unchanged display snapshots',()=>{
 const c=new QueryClient();const invalidate=vi.spyOn(c,'invalidateQueries');const stop=retainWorkerDisplayRefresh(c,'w');const next={priority_score:70,score_reason:'same',rating:4,total_ratings:8};
 h.callback?.({old:{id:'w'},new:next});expect(invalidate).toHaveBeenCalledTimes(4);invalidate.mockClear();h.callback?.({old:{id:'w'},new:{...next,last_seen_at:'new'}});expect(invalidate).not.toHaveBeenCalled();stop();
});
