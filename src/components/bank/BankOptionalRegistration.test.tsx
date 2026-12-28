import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
const h=vi.hoisted(()=>({policy:vi.fn(),identity:vi.fn(),register:vi.fn(),eligibility:vi.fn()}));
vi.mock('@/lib/upiOnboarding',()=>({readRegistrationBankPolicy:h.policy,readSessionIdentity:h.identity}));
vi.mock('@/lib/loginEligibility',()=>({revalidateSignInEligibility:h.eligibility}));
vi.mock('@/lib/bankOnboarding',()=>({registerWorkerWithoutBank:h.register,REGISTRATION_ERROR_TEXT:{unknown:'Unavailable',not_signed_in:'Verify phone again',phone_already_registered:'Already registered'}}));
import {BankOptionalRegistration} from './BankOptionalRegistration';
import i18n from '@/i18n/config';
const actor='11111111-1111-4111-8111-111111111111';
beforeEach(()=>{vi.clearAllMocks();h.policy.mockResolvedValue({bankRequired:false});h.eligibility.mockResolvedValue('not_registered');h.identity.mockResolvedValue({id:actor,phone:'+919876543210'});h.register.mockResolvedValue({ok:true});});
afterEach(()=>{cleanup();});
function show(){const done=vi.fn();render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><BankOptionalRegistration accountId={actor} applicant={{fullName:'Synthetic Worker',services:['maid'],community:'synthetic'}} onCompleted={done}/></QueryClientProvider>);return done;}
describe('explicit optional-bank choice',()=>{
 it.each(['en','hi','te'])('registers only after explicit consent to bank-free choice in %s',async lang=>{await i18n.changeLanguage(lang);const done=show();const button=await screen.findByRole('button');expect(h.register).not.toHaveBeenCalled();fireEvent.click(button);await waitFor(()=>expect(done).toHaveBeenCalledTimes(1));expect(h.register).toHaveBeenCalledWith(expect.objectContaining({accountId:actor,phone:'+919876543210'}));});
 it('unknown policy cannot show a bank-free choice',async()=>{h.policy.mockResolvedValue(null);show();await waitFor(()=>expect(h.policy).toHaveBeenCalled());expect(screen.queryByRole('button')).not.toBeInTheDocument();});
 it('bank-required policy hides the bank-free choice',async()=>{h.policy.mockResolvedValue({bankRequired:true});show();await waitFor(()=>expect(h.policy).toHaveBeenCalled());expect(screen.queryByRole('button')).not.toBeInTheDocument();});
 it('known draft completes through its atomic callback, never ordinary insertion',async()=>{const complete=vi.fn(async()=>({state:'completed' as const,workerId:actor,error:null}));const done=vi.fn();render(<QueryClientProvider client={new QueryClient()}><BankOptionalRegistration accountId={actor} applicant={{fullName:'Worker',services:['maid'],community:'synthetic'}} onCompleted={done} completeDraft={complete}/></QueryClientProvider>);fireEvent.click(await screen.findByRole('button'));await waitFor(()=>expect(done).toHaveBeenCalledTimes(1));expect(complete).toHaveBeenCalledTimes(1);expect(h.register).not.toHaveBeenCalled();expect(h.eligibility).not.toHaveBeenCalled();});
 it('duplicate taps cannot issue duplicate registration',async()=>{let resolve!:(v:unknown)=>void;h.register.mockImplementation(()=>new Promise(r=>{resolve=r;}));const done=show();const button=await screen.findByRole('button');fireEvent.click(button);fireEvent.click(button);await waitFor(()=>expect(h.register).toHaveBeenCalledTimes(1));resolve({ok:true});await waitFor(()=>expect(done).toHaveBeenCalledTimes(1));});
 it('known worker draft is never offered the insertion path',async()=>{h.eligibility.mockResolvedValue('eligible');show();await waitFor(()=>expect(h.eligibility).toHaveBeenCalled());expect(screen.queryByRole('button')).not.toBeInTheDocument();});
 it('duplicate phone failure never becomes successful registration',async()=>{h.register.mockResolvedValue({ok:false,error:'phone_already_registered'});const done=show();fireEvent.click(await screen.findByRole('button'));await screen.findByRole('status');expect(done).not.toHaveBeenCalled();});
});