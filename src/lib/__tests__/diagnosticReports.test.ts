import {beforeEach,expect,it,vi} from 'vitest';
import {clearReports,queueReport,queuedReports,flushReports} from '../diagnosticReports';
import {isNotificationProblem} from '../workerDiagnostics';
beforeEach(() => clearReports());
const report = (key:string,account='own') => ({key,account,observedAt:Date.now(),body:{extra:{client_event_at:'original',offer_generation:2,delivery_verdict:'unverified'}}});
it('network retry preserves original evidence and only removes confirmed uploads',async()=>{
 queueReport(report('r')); await flushReports('own',async()=> 'retry'); expect(queuedReports()[0].attempts).toBe(1);
 const send=vi.fn(async(_body:Record<string,unknown>)=> 'ok' as const); await flushReports('own',send); expect(send.mock.calls[0][0]).toMatchObject({extra:{client_event_at:'original',offer_generation:2}}); expect(queuedReports()).toHaveLength(0);
});
it('different session cannot send prior worker reports',async()=>{queueReport(report('r','old'));const send=vi.fn();await flushReports('new',send);expect(send).not.toHaveBeenCalled();});
it('bounded queue keeps twenty reports and five transport attempts',async()=>{for(let i=0;i<25;i++) queueReport(report(String(i)));expect(queuedReports()).toHaveLength(20);clearReports();queueReport(report('r'));for(let i=0;i<5;i++)await flushReports('own',async()=> 'retry');expect(queuedReports()).toHaveLength(0);});
it('no ACK is unknown, not proven notification failure',()=>{expect(isNotificationProblem({permission:'granted',tokenRegistered:true,offer:'sent_not_confirmed'})).toBe(false);expect(isNotificationProblem({permission:'denied',tokenRegistered:true,offer:'sent_not_confirmed'})).toBe(true);});
it('logout during an in-flight report cannot resurrect evidence',async()=>{queueReport(report('r'));let resolve:(v:'retry')=>void;const work=flushReports('own',()=>new Promise(r=>resolve=r));clearReports();resolve!('retry');await work;expect(queuedReports()).toHaveLength(0);});
