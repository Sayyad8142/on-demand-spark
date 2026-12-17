import { beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
const h = vi.hoisted(() => {
  const confirm=vi.fn(), rpc=vi.fn(), session=vi.fn(), previous=window.Capacitor;
  window.Capacitor={ Plugins:{ AuthBridge:{confirmForegroundOpen:confirm}} } as never;
  return {confirm,rpc,session,previous};
});
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>true}}));
vi.mock('@capacitor/app',()=>({App:{addListener:async()=>({remove:vi.fn()})}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:h.session},rpc:(...args:unknown[])=>({abortSignal:()=>h.rpc(...args)})}}));
import { useVerifiedAppOpen } from '../useVerifiedAppOpen';
import { setStartupAccount } from '@/lib/startupSession';
beforeEach(()=>{vi.clearAllMocks();setStartupAccount('A');h.session.mockResolvedValue({data:{session:{user:{id:'A'}}}});h.rpc.mockResolvedValue({data:{success:true},error:null});Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});});
afterAll(()=>{window.Capacitor=h.previous;});
describe('native genuine foreground opening',()=>{
  it('locked or unfocused Android activity never counts as an app opening',async()=>{
    h.confirm.mockResolvedValue({foreground:false,observedAt:Date.now()});renderHook(()=>useVerifiedAppOpen('A'));
    await waitFor(()=>expect(h.confirm).toHaveBeenCalledOnce());expect(h.rpc).not.toHaveBeenCalled();
  });
  it('retains original native observation rather than request receipt time',async()=>{
    const original=Date.now()-1000;h.confirm.mockResolvedValue({foreground:true,observedAt:original});renderHook(()=>useVerifiedAppOpen('A'));
    await waitFor(()=>expect(h.rpc).toHaveBeenCalledOnce());expect(h.rpc.mock.calls[0][1]._observed_at).toBe(new Date(original).toISOString());
  });
});
