import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
const h=vi.hoisted(()=>({verify:vi.fn(),otp:vi.fn(),session:vi.fn(),invoke:vi.fn(),rpc:vi.fn(),toast:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{verifyOtp:h.verify,signInWithOtp:h.otp,getSession:h.session},functions:{invoke:h.invoke},rpc:h.rpc}}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:null,loading:false,clearRejectedLoginSession:vi.fn()})}));
vi.mock('@/hooks/use-toast',()=>({useToast:()=>({toast:h.toast})}));
vi.mock('@/components/ui/input-otp',()=>({InputOTP:({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled?:boolean})=><input aria-label="Test phone OTP" value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}/>,InputOTPGroup:()=>null,InputOTPSlot:()=>null}));
vi.mock('@/components/CommunityPicker',()=>({CommunityPicker:({onChange}:{onChange:(value:string)=>void})=><select aria-label="Community" onChange={e=>onChange(e.target.value)}><option value="">Choose</option><option value="synthetic">Synthetic</option></select>}));
vi.mock('@/lib/workerOperationalState',()=>({readWorkerOperationalState:async()=>({kind:'confirmed',state:{contract_version:1,status:'fresh_registration_required',worker_id:null,bank_requirement:'required'}})}));
import OtpVerify from './OtpVerify';
import Auth from './Auth';
import {REVIEW_ACCOUNT} from '@/lib/bankVerificationReview';
import {setStartupAccount} from '@/lib/startupSession';
beforeEach(()=>{setStartupAccount(REVIEW_ACCOUNT);vi.clearAllMocks();localStorage.clear();sessionStorage.clear();vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','approved');vi.stubEnv('VITE_SUPABASE_URL','https://isolated.example.test');h.session.mockResolvedValue({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'synthetic'}}});h.verify.mockResolvedValue({data:{user:{id:REVIEW_ACCOUNT},session:{access_token:'synthetic'}},error:null});h.otp.mockResolvedValue({error:null});h.invoke.mockResolvedValue({data:{worker_id:REVIEW_ACCOUNT,onboarding_state:'draft',restricts_work:true},error:null});});
afterEach(()=>{cleanup();vi.unstubAllEnvs();});
function otp(){render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={[{pathname:'/otp-verify',state:{phone:'9876543210',mode:'onboarding',signUpData:{fullName:'Synthetic Worker',services:['maid'],community:'synthetic'}}}]}><Routes><Route path="/otp-verify" element={<OtpVerify/>}/><Route path="/bank-onboarding" element={<p>Authenticated bank choices</p>}/></Routes></MemoryRouter></QueryClientProvider>);}
describe('phone authentication before bank verification',()=>{
 it('retries draft creation using the same verified session, never the consumed OTP',async()=>{
  h.invoke.mockResolvedValueOnce({error:{context:new Response(JSON.stringify({error:{code:'onboarding_disabled'}}),{status:503})}}).mockResolvedValue({data:{worker_id:REVIEW_ACCOUNT,onboarding_state:'draft',restricts_work:true},error:null});
  otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});
  await waitFor(()=>expect(h.toast).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button',{name:'Retry secure setup'}));await screen.findByText('Authenticated bank choices');
  expect(h.verify).toHaveBeenCalledTimes(1);expect(h.invoke).toHaveBeenCalledTimes(2);expect(h.rpc).not.toHaveBeenCalled();
 });
 it('account switch after failed prepare cannot reuse the prior verified applicant',async()=>{
  h.invoke.mockResolvedValue({error:{context:new Response(JSON.stringify({error:{code:'onboarding_disabled'}}),{status:503})}});
  otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());
  h.session.mockResolvedValue({data:{session:{user:{id:'other'}}}});fireEvent.click(screen.getByRole('button',{name:'Retry secure setup'}));
  await waitFor(()=>expect(h.toast).toHaveBeenCalledTimes(2));expect(h.verify).toHaveBeenCalledTimes(1);expect(h.invoke).toHaveBeenCalledTimes(1);
 });
 it('token replacement after failed prepare cannot reuse previous OTP evidence',async()=>{
  h.invoke.mockResolvedValue({error:{context:new Response(JSON.stringify({error:{code:'onboarding_disabled'}}),{status:503})}});
  otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());
  h.session.mockResolvedValue({data:{session:{user:{id:REVIEW_ACCOUNT},access_token:'replacement'}}});fireEvent.click(screen.getByRole('button',{name:'Retry secure setup'}));
  await waitFor(()=>expect(h.toast).toHaveBeenCalledTimes(2));expect(h.verify).toHaveBeenCalledTimes(1);expect(h.invoke).toHaveBeenCalledTimes(1);expect(screen.queryByText('Authenticated bank choices')).toBeNull();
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
 it('OTP success prepares own draft with providers OFF and routes to bank setup without register RPC',async()=>{vi.stubEnv('VITE_BANK_VERIFICATION_STAGING','');otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await screen.findByText('Authenticated bank choices');expect(h.verify).toHaveBeenCalledWith({phone:'+919876543210',token:'123456',type:'sms'});expect(h.invoke).toHaveBeenCalledWith('worker-bank-onboarding',{body:{action:'prepare',full_name:'Synthetic Worker'},headers:{Authorization:'Bearer synthetic'},signal:expect.any(AbortSignal)});expect(h.rpc).not.toHaveBeenCalled();expect(h.invoke.mock.calls.every(([,opts])=>opts.body.action==='prepare')).toBe(true);});
 it('incorrect OTP cannot prepare a worker or verification payment',async()=>{h.verify.mockResolvedValue({data:{user:null},error:new Error('Incorrect code')});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());expect(h.invoke).not.toHaveBeenCalled();expect(screen.queryByText('Authenticated bank choices')).not.toBeInTheDocument();});
 it('unavailable prepare retains account-bound resume metadata without registering',async()=>{h.invoke.mockResolvedValue({error:{context:new Response(JSON.stringify({error:{code:'onboarding_disabled'}}),{status:503})}});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());expect(sessionStorage.getItem(`bank-applicant:${REVIEW_ACCOUNT}`)).toContain('Synthetic Worker');expect(h.rpc).not.toHaveBeenCalled();expect(screen.queryByText('Authenticated bank choices')).not.toBeInTheDocument();});
 it('an optional-bank config never bypasses a failed mandatory registration service',async()=>{h.invoke.mockResolvedValue({error:{context:new Response(JSON.stringify({error:{code:'onboarding_disabled'}}),{status:503})}});h.rpc.mockResolvedValue({data:{bank_required:false},error:null});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalled());expect(screen.queryByText('Authenticated bank choices')).toBeNull();expect(h.rpc).not.toHaveBeenCalled();});
 it('missing draft service routes a fresh OTP applicant to mandatory manual registration, not bank-free signup',async()=>{h.invoke.mockResolvedValue({error:{context:new Response('{}',{status:404})}});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await screen.findByText('Authenticated bank choices');expect(h.rpc).not.toHaveBeenCalled();});
 it('reused-number hold is shown without restarting OTP or preparing financial verification',async()=>{h.invoke.mockResolvedValue({data:{error:{code:'worker_reregistration_restricted'}}});otp();fireEvent.change(screen.getByLabelText('Test phone OTP'),{target:{value:'123456'}});await waitFor(()=>expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({description:'Registration with this number is temporarily restricted. Please contact your Didi Now manager.'})));expect(screen.queryByText('Authenticated bank choices')).toBeNull();expect(h.verify).toHaveBeenCalledTimes(1);});
 it('staged Step 1 Continue sends phone OTP before any bank screen',async()=>{const view=render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><Routes><Route path="*" element={<Auth/>}/></Routes></MemoryRouter></QueryClientProvider>);fireEvent.mouseDown(screen.getByRole('tab',{name:/Create new account/}),{button:0,ctrlKey:false});await waitFor(()=>expect(view.container.querySelector('#signup-name')).not.toBeNull());for(const [id,value] of [['signup-name','Synthetic Worker'],['signup-phone','9876543210']])fireEvent.change(view.container.querySelector(`#${id}`)!,{target:{value}});fireEvent.change(screen.getByLabelText('Community'),{target:{value:'synthetic'}});fireEvent.click(screen.getByRole('button',{name:/Maid/}));fireEvent.click(screen.getByRole('button',{name:'Verify phone & continue'}));await waitFor(()=>expect(h.otp).toHaveBeenCalledWith({phone:'+919876543210'}));expect(screen.queryByTestId('signup-bank-setup')).not.toBeInTheDocument();expect(h.invoke).not.toHaveBeenCalled();});
});