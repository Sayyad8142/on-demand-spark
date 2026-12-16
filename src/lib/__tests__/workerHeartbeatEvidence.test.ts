import {beforeEach,expect,it,vi} from 'vitest';
const h=vi.hoisted(()=>({invoke:vi.fn(),permission:vi.fn(),session:vi.fn(),installed:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:h.session},functions:{invoke:h.invoke}}}));
vi.mock('@capacitor/core',()=>({Capacitor:{getPlatform:()=> 'android',isNativePlatform:()=>true}}));
vi.mock('@capacitor/push-notifications',()=>({PushNotifications:{checkPermissions:h.permission}}));
vi.mock('@/lib/installedVersion',()=>({loadInstalledVersion:h.installed}));
import {sendWorkerHeartbeat} from '../workerHeartbeat';
import {setStartupAccount} from '../startupSession';
import {clearDiagnostics,recordDiagnostic,pendingDiagnostics} from '../diagnosticsSync';
beforeEach(()=>{setStartupAccount(undefined);vi.clearAllMocks();clearDiagnostics();h.session.mockResolvedValue({data:{session:{access_token:'synthetic',user:{id:'own'}}}});h.permission.mockResolvedValue({receive:'denied'});h.installed.mockResolvedValue({version:'10.0.10',build:110,platform:'android',source:'native'});h.invoke.mockResolvedValue({data:{ok:true},error:null});});
it('post-boot repair uses the adopted account and its authenticated token',async()=>{
 setStartupAccount('own');
 expect(await sendWorkerHeartbeat('own-worker','post_boot_verify',undefined,'own')).toBe(true);
 expect(h.invoke.mock.calls[0][1]).toMatchObject({body:{worker_id:'own-worker',heartbeat_reason:'post_boot_verify'},headers:{Authorization:'Bearer synthetic'}});
 setStartupAccount(undefined);
});
it('a different verified session never sends the initiating worker heartbeat',async()=>{
 setStartupAccount('expected');
 expect(await sendWorkerHeartbeat('expected-worker','open',undefined,'expected')).toBe(false);
 expect(h.invoke).not.toHaveBeenCalled(); setStartupAccount(undefined);
});
it('denied permission and actual version/build use the hosted top-level contract',async()=>{
 await sendWorkerHeartbeat('own-worker','interval');
 expect(h.invoke.mock.calls[0][1].body).toMatchObject({worker_id:'own-worker',app_version:'10.0.10',build_number:110,notification_permission:'denied',notification_permission_granted:false,heartbeat_reason:'interval',device_info:{foreground_open_observed:false}});
});
it('unknown permission does not overwrite a known permission as denied',async()=>{h.permission.mockRejectedValue(Error('unsupported'));await sendWorkerHeartbeat('own-worker','open');expect(h.invoke.mock.calls[0][1].body).not.toHaveProperty('notification_permission_granted');expect(h.invoke.mock.calls[0][1].body.device_info.notification_permission).toBe('unknown');});
it('last-known availability uses heartbeat while unverified network batch uploads stay gated',async()=>{
 recordDiagnostic('network_lost',{},Date.now()-1000);
 await sendWorkerHeartbeat('own-worker','foreground',{is_available:false,is_busy:false,observed_at:'2026-12-16T10:00:00Z',source:'server_profile_cache'});
 expect(pendingDiagnostics()).toHaveLength(1);
 expect(h.invoke).toHaveBeenCalledTimes(1);
 expect(h.invoke.mock.calls[0][1].body.device_info).not.toHaveProperty('diagnostic_observations');
 expect(h.invoke.mock.calls[0][1].body.device_info).toMatchObject({availability_last_known:{is_available:false,observed_at:'2026-12-16T10:00:00Z'}});
});
it('expired or absent authentication never sends an anonymous heartbeat',async()=>{h.session.mockResolvedValue({data:{session:null}});await sendWorkerHeartbeat('own-worker','open');expect(h.invoke).not.toHaveBeenCalled();});
it('unknown native version never overwrites installed version metadata',async()=>{h.installed.mockResolvedValue({version:'Unknown',build:null,platform:'android',source:'unknown'});await sendWorkerHeartbeat('own-worker','interval');expect(h.invoke.mock.calls[0][1].body).not.toHaveProperty('app_version');});
