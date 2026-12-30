import {act,renderHook} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
const h=vi.hoisted(()=>({health:vi.fn(),user:vi.fn(),from:vi.fn()}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>false}}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getUser:h.user},from:h.from}}));
vi.mock('@/lib/pushToken',()=>({getPushHealthSnapshot:h.health,syncTokenToBackend:vi.fn()}));
import {usePushRegister} from '../usePushRegister';
import {setStartupAccount,invalidateStartupAccount} from '@/lib/startupSession';
beforeEach(()=>{vi.clearAllMocks();setStartupAccount('A');h.user.mockResolvedValue({data:{user:{id:'A'}}});});
it('uses only current operational notification health, never historical token fallback',async()=>{
 h.health.mockResolvedValue({isHealthy:true,backendToken:'current'});const hook=renderHook(()=>usePushRegister());
 await act(async()=>{expect(await hook.result.current.checkRegistrationStatus()).toEqual({isRegistered:true,token:'current'});});
 expect(h.from).not.toHaveBeenCalled();expect(h.health).toHaveBeenCalledWith('A');hook.unmount();
});
it('unknown identity or outage cannot report an old registration as healthy',async()=>{
 h.health.mockRejectedValue(new Error('unavailable'));const hook=renderHook(()=>usePushRegister());
 await act(async()=>{expect(await hook.result.current.checkRegistrationStatus()).toEqual({isRegistered:false,token:null});});
 expect(h.from).not.toHaveBeenCalled();expect(hook.result.current.registeredToken).toBeNull();hook.unmount();
});
it('same-account logout and login discard pending notification health',async()=>{
 h.health.mockImplementation(async()=>{invalidateStartupAccount();setStartupAccount('A');return {isHealthy:true,backendToken:'old'};});const hook=renderHook(()=>usePushRegister());
 await act(async()=>{expect(await hook.result.current.checkRegistrationStatus()).toEqual({isRegistered:false,token:null});});
 expect(hook.result.current.registeredToken).toBeNull();hook.unmount();
});