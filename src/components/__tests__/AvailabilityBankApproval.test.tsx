import {describe,it,expect,vi,beforeEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {AvailabilityToggle} from '../AvailabilityToggle';
const mocks=vi.hoisted(()=>({invoke:vi.fn(),approval:'approved',toast:vi.fn()}));
vi.mock('@/lib/ownWorker',()=>({readOwnWorkerStatus:async()=>({data:{is_available:false,approval_status:'approved',availability_requires_approval:true},error:null})}));
vi.mock('@/lib/readLoop',()=>({startReadLoop:({read}:{read:()=>void})=>{void read();return ()=>{};}}));
vi.mock('@/lib/requestTimeout',()=>({boundedRead:(fn:()=>unknown)=>fn()}));
vi.mock('@/hooks/use-toast',()=>({useToast:()=>({toast:mocks.toast})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:(table:string)=>{const chain={select:()=>chain,eq:()=>chain,single:async()=>({data:{approval_status:mocks.approval,availability_requires_approval:true},error:null}),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({data:table==='worker_availability'?[{slots:['07:00']}]:[],error:null}).then(resolve)};return chain;},channel:()=>{const c={on:()=>c,subscribe:()=>c};return c;},removeChannel:vi.fn(),functions:{invoke:mocks.invoke}}}));
beforeEach(()=>{cleanup();mocks.approval='approved';vi.clearAllMocks();});
describe('server confirmed availability ON',()=>{
 it('never displays ON while the mandatory bank decision is pending or refused',async()=>{let finish!:(v:unknown)=>void;mocks.invoke.mockImplementation(()=>new Promise(r=>{finish=r;}));render(<AvailabilityToggle workerId="own-worker"/>);const toggle=await screen.findByRole('switch');fireEvent.click(toggle);await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledOnce());expect(toggle).toHaveAttribute('aria-checked','false');finish({data:{ok:false,error:'BANK_VERIFICATION_REQUIRED: current bank unverified'},error:null});await waitFor(()=>expect(toggle).not.toHaveAttribute('aria-busy','true'));expect(toggle).toHaveAttribute('aria-checked','false');expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({title:'Bank verification required'}));});
 it('Admin approval incomplete prevents any ON request',async()=>{mocks.approval='pending_approval';render(<AvailabilityToggle workerId="own-worker"/>);fireEvent.click(await screen.findByRole('switch'));await waitFor(()=>expect(mocks.toast).toHaveBeenCalled());expect(mocks.invoke).not.toHaveBeenCalled();expect(screen.getByRole('switch')).toHaveAttribute('aria-checked','false');});
 it('shows ON only after server confirmation',async()=>{mocks.invoke.mockResolvedValue({data:{ok:true},error:null});render(<AvailabilityToggle workerId="own-worker"/>);fireEvent.click(await screen.findByRole('switch'));await waitFor(()=>expect(screen.getByRole('switch')).toHaveAttribute('aria-checked','true'));});
});
