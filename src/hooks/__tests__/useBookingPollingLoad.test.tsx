import { act, renderHook } from '@testing-library/react';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const h=vi.hoisted(()=>({invoke:vi.fn(),process:vi.fn(),native:false}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{functions:{invoke:h.invoke}}}));
vi.mock('@/services/bookingAlertCoordinator',()=>({processIncomingBooking:h.process}));
vi.mock('@/lib/missedBookingDiagnostics',()=>({reportMissedBooking:vi.fn()}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>h.native}}));
import {useBookingPollingFallback} from '../useBookingPollingFallback';
import {OFFERS_RESYNC_EVENT} from '@/lib/offerFreshness';
beforeEach(()=>{vi.useFakeTimers();vi.clearAllMocks();h.native=false;h.invoke.mockResolvedValue({data:{pending:[]},error:null});Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});Object.defineProperty(navigator,'onLine',{configurable:true,value:true});});
afterEach(()=>vi.useRealTimers());
const tick=(ms=0)=>act(async()=>{await vi.advanceTimersByTimeAsync(ms);});
it('makes 360 healthy foreground calls per half-open hour, no offline-worker calls',async()=>{
 const hook=renderHook(({online})=>useBookingPollingFallback('w',online),{initialProps:{online:true}});await tick(3_599_999);expect(h.invoke).toHaveBeenCalledTimes(360);
 hook.rerender({online:false});await tick(3_600_000);expect(h.invoke).toHaveBeenCalledTimes(360);hook.unmount();
});
it('resync and network recovery immediately check offers without overlapping requests',async()=>{
 let finish!:(v:unknown)=>void;h.invoke.mockImplementation(()=>new Promise(r=>{finish=r;}));const hook=renderHook(()=>useBookingPollingFallback('w',true));await tick();
 window.dispatchEvent(new Event(OFFERS_RESYNC_EVENT));window.dispatchEvent(new Event('online'));await tick(5_000);expect(h.invoke).toHaveBeenCalledTimes(1);
 hook.unmount();finish({data:{pending:[]},error:null});await tick();expect(h.process).not.toHaveBeenCalled();
});
it('never delivers a late old-worker reply after switching accounts',async()=>{
 let finish!:(v:unknown)=>void;h.invoke.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));const hook=renderHook(({id})=>useBookingPollingFallback(id,true),{initialProps:{id:'a'}});await tick();hook.rerender({id:'b'});await tick();
 finish({data:{pending:[{booking_request_id:'a-offer',booking_id:'a-job',status:'pending',timeout_at:new Date(Date.now()+60_000).toISOString(),booking:{id:'a-job'}}]},error:null});await tick();expect(h.process).not.toHaveBeenCalled();hook.unmount();
});
it('preserves the ten-minute scheduled display boundary and skips recovered requests',async()=>{
 const booking=(id:string,minutes:number)=>{const d=new Date(Date.now()+minutes*60_000);return {booking_request_id:id,booking_id:id,status:'pending',timeout_at:new Date(Date.now()+60_000).toISOString(),booking:{id,booking_type:'scheduled',scheduled_date:d.toISOString().slice(0,10),scheduled_time:d.toISOString().slice(11,19),prealert_sent:false}};};
 h.invoke.mockResolvedValue({data:{pending:[booking('too-early',20),booking('inside',9),{...booking('recovered',9),recovered:true}]},error:null});const hook=renderHook(()=>useBookingPollingFallback('w',true));await tick();expect(h.process).toHaveBeenCalledTimes(1);expect(h.process).toHaveBeenCalledWith(expect.objectContaining({bookingId:'inside'}));hook.unmount();
});
