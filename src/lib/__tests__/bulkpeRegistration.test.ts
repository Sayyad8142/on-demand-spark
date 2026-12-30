import {describe,it,expect,vi} from 'vitest';
const scope=vi.hoisted(()=>({current:true}));
vi.mock('../startupSession',()=>({captureStartupScope:()=>({current:()=>scope.current,signal:new AbortController().signal})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:vi.fn(),functions:{invoke:vi.fn()},auth:{getSession:vi.fn()}}}));
import {registerFreshWorkerWithBulkpe} from '../bankOnboarding';
const id='11111111-1111-4111-8111-111111111111';
const input={accountId:'acct',fullName:' Fresh Worker ',services:['maid'],community:'c1'};
const read=async()=>({id:'acct',phone:'919876543210'});
const fresh=async()=>({kind:'confirmed',state:{status:'fresh_registration_required',registration_restricted:false}}) as never;
describe('BulkPe applicant registration handoff',()=>{
 it('sends only identity fields with the verified session phone and accepts a real worker id',async()=>{
  scope.current=true;const submit=vi.fn().mockResolvedValue({ok:true,worker_id:id,approval_status:'pending_approval'});
  expect(await registerFreshWorkerWithBulkpe(input,submit,read as never,fresh)).toEqual({ok:true,workerId:id});
  expect(submit).toHaveBeenCalledExactlyOnceWith({full_name:'Fresh Worker',phone:'+919876543210',service_types:['maid'],community:'c1'});
 });
 it.each([[{ok:true},'unknown'],[{ok:true,worker_id:'not-a-uuid'},'unknown'],[{error:'phone_already_registered'},'phone_already_registered'],[{error:'fresh_otp_required'},'fresh_otp_required'],[null,'unknown']])('never claims success for %j',async(reply,error)=>{
  scope.current=true;expect(await registerFreshWorkerWithBulkpe(input,async()=>reply,read as never,fresh)).toEqual({ok:false,error});
 });
 it('a rejected session asks for phone verification instead of a generic failure',async()=>{scope.current=true;expect(await registerFreshWorkerWithBulkpe(input,async()=>{throw Error('worker_sign_in_required');},read as never,fresh)).toEqual({ok:false,error:'fresh_otp_required'});});
 it.each([['current','login_already_linked'],['reauthentication_required','reauthentication_required'],['unavailable','unknown']])('server state %s never submits',async(status,error)=>{
  scope.current=true;const submit=vi.fn();expect(await registerFreshWorkerWithBulkpe(input,submit,read as never,async()=>({kind:'confirmed',state:{status,registration_restricted:false}}) as never)).toEqual({ok:false,error});expect(submit).not.toHaveBeenCalled();
 });
 it('restricted number, other account or missing phone never submits',async()=>{
  scope.current=true;const submit=vi.fn();
  expect(await registerFreshWorkerWithBulkpe(input,submit,read as never,async()=>({kind:'confirmed',state:{status:'fresh_registration_required',registration_restricted:true}}) as never)).toEqual({ok:false,error:'worker_reregistration_restricted'});
  expect(await registerFreshWorkerWithBulkpe(input,submit,(async()=>({id:'other',phone:'919876543210'})) as never,fresh)).toEqual({ok:false,error:'not_signed_in'});
  expect(await registerFreshWorkerWithBulkpe(input,submit,(async()=>({id:'acct',phone:null})) as never,fresh)).toEqual({ok:false,error:'not_signed_in'});
  expect(submit).not.toHaveBeenCalled();
 });
 it('an account change during the request discards the answer',async()=>{scope.current=true;const submit=vi.fn(async()=>{scope.current=false;return {ok:true,worker_id:id};});expect(await registerFreshWorkerWithBulkpe(input,submit,read as never,fresh)).toEqual({ok:false,error:'not_signed_in'});});
});
