import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
const h=vi.hoisted(()=>({verify:vi.fn(),otp:vi.fn(),session:vi.fn(),invoke:vi.fn(),rpc:vi.fn(),toast:vi.fn(),operational:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{verifyOtp:h.verify,signInWithOtp:h.otp,getSession:h.session},functions:{invoke:h.invoke},rpc:h.rpc}}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:null,loading:false,clearRejectedLoginSession:vi.fn()})}));
vi.mock('@/hooks/use-toast',()=>({useToast:()=>({toast:h.toast})}));
vi.mock('@/components/ui/input-otp',()=>({InputOTP:({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled?:boolean})=><input aria-label="Test phone OTP" value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}/>,InputOTPGroup:()=>null,InputOTPSlot:()=>null}));
vi.mock('@/components/CommunityPicker',()=>({CommunityPicker:({onChange}:{onChange:(value:string)=>void})=><select aria-label="Community" onChange={e=>onChange(e.target.value)}><option value="">Choose</option><option value="synthetic">Synthetic</option></select>}));
vi.mock('@/lib/workerOperationalState',()=>({readWorkerOperationalState:h.operational}));
import OtpVerify from './OtpVerify';
import Auth from './Auth';
import {REVIEW_ACCOUNT} from '@/lib/bankVerificationReview';
import {setStartupAccount} from '@/lib/startupSession';
const fresh={kind:'confirmed',state:{contract_version:1,status:'fresh_registration_required',worker_id:null,bank_requirement:'required'}};
beforeEach(()=>{setStartupAccount(REVIEW_ACCOUNT);vi.clearAllMocks();h.operational.mockResolvedValue(fresh);localStorage.clear();sessionStorage.clear();vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','approved');vi.stubEnv('VITE_SUPABASE_URL','https://isolated.example.test');h.session.mockResolvedValue({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'synthetic'}}});h.verify.mockResolvedValue({data:{user:{id:REVIEW_ACCOUNT},session:{access_token:'synthetic'}},error:null});h.otp.mockResolvedValue({error:null});h.invoke.mockResolvedValue({data:{worker_id:REVIEW_ACCOUNT,onboarding_state:'draft',restricts_work:true},error:null});});
afterEach(()=>{cleanup();vi.unstubAllEnvs();});
function otp(mode="onboarding"){render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={[{pathname:'/otp-verify',state:{phone:'9876543210',mode,signUpData:{fullName:'Synthetic Worker',services:['maid'],community:'synthetic'}}}]}><Routes><Route path="/otp-verify" element={<OtpVerify/>}/><Route path="/bank-onboarding" element={<p>Authenticated bank choices</p>}/></Routes></MemoryRouter></QueryClientProvider>);}
describe('phone authentication before bank verification',()=>{
 it.each(['onboarding','signup'])('fresh %s eligibility never calls the absent draft service',async mode=>{
  h.invoke.mockRejectedValue(new Error('Failed to send a request to the Edge Function'));
  otp(mode);fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});
  await screen.findByText('Authenticated bank choices');expect(h.verify).toHaveBeenCalledTimes(1);expect(h.invoke).not.toHaveBeenCalled();expect(h.rpc).not.toHaveBeenCalled();
 });
 it('eligibility retry reuses verified authentication and preserves applicant details',async()=>{
  h.operational.mockResolvedValueOnce({kind:'unavailable',reason:'read_failed'}).mockResolvedValue(fresh);
  otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});
  await waitFor(()=>expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({description:'Could not check registration eligibility. Please try again.'})));
  expect(sessionStorage.getItem(`bank-applicant:${REVIEW_ACCOUNT}`)).toContain('Synthetic Worker');
  fireEvent.click(screen.getByRole('button',{name:'Retry secure setup'}));await screen.findByText('Authenticated bank choices');expect(h.verify).toHaveBeenCalledTimes(1);expect(h.invoke).not.toHaveBeenCalled();
 });
 it('account switch after failed eligibility cannot reuse a prior applicant',async()=>{
  h.operational.mockResolvedValue({kind:'unavailable',reason:'read_failed'});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());
  h.session.mockResolvedValue({data:{session:{user:{id:'other'}}}});fireEvent.click(screen.getByRole('button',{name:'Retry secure setup'}));await waitFor(()=>expect(h.toast).toHaveBeenCalledTimes(2));expect(h.verify).toHaveBeenCalledTimes(1);expect(h.operational).toHaveBeenCalledTimes(1);expect(screen.queryByText('Authenticated bank choices')).toBeNull();
 });
 it('same-account refresh retries server eligibility instead of requiring another OTP',async()=>{
  h.operational.mockResolvedValueOnce({kind:'unavailable',reason:'session_changed'}).mockResolvedValue(fresh);otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());
  h.session.mockResolvedValue({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'replacement'}}});fireEvent.click(screen.getByRole('button',{name:'Retry secure setup'}));await screen.findByText('Authenticated bank choices');expect(h.verify).toHaveBeenCalledTimes(1);expect(h.operational).toHaveBeenCalledTimes(2);
 });
 it('reload resumes a matching session but still requires server fresh eligibility',async()=>{
  h.session.mockResolvedValue({data:{session:{user:{id:REVIEW_ACCOUNT,phone:'919876543210'},access_token:'synthetic'}}});otp();await screen.findByRole('button',{name:'Retry secure setup'});fireEvent.click(screen.getByRole('button',{name:'Retry secure setup'}));await screen.findByText('Authenticated bank choices');expect(h.verify).not.toHaveBeenCalled();expect(h.operational).toHaveBeenCalledTimes(1);expect(h.otp).not.toHaveBeenCalled();
 });
 it('provider switches OFF still send OTP without unsigned bank setup',async()=>{
  vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','');const view=render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><Auth/></MemoryRouter></QueryClientProvider>);
  fireEvent.mouseDown(screen.getByRole('tab',{name:/Create new account/}),{button:0,ctrlKey:false});
  await waitFor(()=>expect(view.container.querySelector('#signup-name')).not.toBeNull());
  for(const [id,value] of [['signup-name','Synthetic Worker'],['signup-phone','9876543210']])fireEvent.change(view.container.querySelector(`#${id}`)!,{target:{value}});
  fireEvent.change(screen.getByLabelText('Community'),{target:{value:'synthetic'}});fireEvent.click(screen.getByRole('button',{name:/Maid/}));
  expect(screen.getByRole('button',{name:/Payout/ })).toBeDisabled();expect(screen.getByRole('button',{name:/Confirm/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Verify phone & continue'}));await waitFor(()=>expect(h.otp).toHaveBeenCalledWith({phone:'+919876543210'}));expect(h.invoke).not.toHaveBeenCalled();
  expect(screen.queryByTestId('signup-bank-setup')).not.toBeInTheDocument();expect(h.toast).not.toHaveBeenCalled();
 });
 it('incorrect OTP cannot check eligibility or create registration',async()=>{h.verify.mockResolvedValue({data:{user:null},error:new Error('Incorrect code')});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());expect(h.operational).not.toHaveBeenCalled();expect(h.invoke).not.toHaveBeenCalled();});
 it.each([false,true])('server reauthentication restriction=%s is shown without another OTP',async restricted=>{h.operational.mockResolvedValue({kind:'confirmed',state:{...fresh.state,status:'reauthentication_required',...(restricted?{registration_restricted:true}:{})}});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({description:restricted?'Registration with this number is temporarily restricted. Please contact your Didi Now manager.':'Please verify your phone number again.'})));expect(screen.queryByText('Authenticated bank choices')).toBeNull();expect(h.verify).toHaveBeenCalledTimes(1);expect(h.invoke).not.toHaveBeenCalled();});
 it('staged Step 1 Continue sends phone OTP before any bank screen',async()=>{const view=render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><Routes><Route path="*" element={<Auth/>}/></Routes></MemoryRouter></QueryClientProvider>);fireEvent.mouseDown(screen.getByRole('tab',{name:/Create new account/}),{button:0,ctrlKey:false});await waitFor(()=>expect(view.container.querySelector('#signup-name')).not.toBeNull());for(const [id,value] of [['signup-name','Synthetic Worker'],['signup-phone','9876543210']])fireEvent.change(view.container.querySelector(`#${id}`)!,{target:{value}});fireEvent.change(screen.getByLabelText('Community'),{target:{value:'synthetic'}});fireEvent.click(screen.getByRole('button',{name:/Maid/}));fireEvent.click(screen.getByRole('button',{name:'Verify phone & continue'}));await waitFor(()=>expect(h.otp).toHaveBeenCalledWith({phone:'+919876543210'}));expect(screen.queryByTestId('signup-bank-setup')).not.toBeInTheDocument();expect(h.invoke).not.toHaveBeenCalled();});
});