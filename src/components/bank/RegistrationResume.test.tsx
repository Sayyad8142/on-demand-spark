import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
vi.mock('@/lib/workerOperationalState',()=>({readWorkerOperationalState:async()=>({kind:'unavailable',reason:'not_installed'})}));
vi.mock('@/lib/upiOnboarding',()=>({samePayoutSession:async()=>true,readRegistrationBankPolicy:async()=>({bankRequired:false})}));
vi.mock('@/components/CommunityPicker',()=>({CommunityPicker:({onChange}:{onChange:(s:string)=>void})=><button onClick={()=>onChange('phf')} type="button">Choose synthetic community</button>}));
import {RegistrationResume} from './RegistrationResume';
afterEach(()=>{cleanup();sessionStorage.clear();});
describe('explicit safe personal-detail recovery',()=>{
 it('re-enters personal fields only and resumes after server preparation',async()=>{const invoke=vi.fn().mockResolvedValue({onboarding_state:'draft',worker_id:'11111111-1111-4111-8111-111111111111',restricts_work:true});const done=vi.fn();render(<QueryClientProvider client={new QueryClient()}><RegistrationResume accountId="synthetic" api={{invoke}} onRecovered={done}/></QueryClientProvider>);expect(screen.getByRole('button',{name:'Continue'})).toBeDisabled();fireEvent.change(screen.getByRole('textbox'),{target:{value:'Synthetic Worker'}});fireEvent.click(screen.getByRole('button',{name:'Choose synthetic community'}));fireEvent.click(screen.getByRole('checkbox',{name:'Maid Service'}));fireEvent.click(screen.getByRole('button',{name:'Continue'}));await waitFor(()=>expect(done).toHaveBeenCalledWith({fullName:'Synthetic Worker',services:['maid'],community:'phf'}));expect(invoke).toHaveBeenCalledExactlyOnceWith({action:'prepare',full_name:'Synthetic Worker'});expect(sessionStorage.getItem('bank-applicant:synthetic')).not.toContain('account_number');});
});