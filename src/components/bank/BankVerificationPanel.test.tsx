import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup,act} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BankVerificationPanel,BankVerificationReadiness} from './BankVerificationPanel';
import {BankSetupOptions} from './BankSetupOptions';
import {BANK_CONSENT_TEXT,type BankVerificationTransport} from '@/lib/bankVerification';
import {makeBankReviewTransport,REVIEW_ACCOUNT,syntheticBankSession} from '@/lib/bankVerificationReview';
import i18n from '@/i18n/config';
const show=(ui:React.ReactNode)=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>{ui}</QueryClientProvider>);
afterEach(async()=>{vi.useRealTimers();cleanup();sessionStorage.clear();await i18n.changeLanguage('en');});
describe('worker verification interaction',()=>{
 it('automatically reconciles foreground pending verification without another create',async()=>{
  vi.useFakeTimers({toFake:['setInterval','clearInterval']});let checks=0;
  const invoke=vi.fn(async(b:any)=>syntheticBankSession(b.action==='status'&&++checks>1?'awaiting_confirmation':'pending'));
  show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke,readiness:async()=>null}} onboarding/>);
  await screen.findByText('Verification pending',{exact:true});await act(async()=>{await vi.advanceTimersByTimeAsync(5001);});
  await screen.findByRole('button',{name:'Confirm bank account'});expect(invoke.mock.calls.every(([b])=>b.action==='current'||b.action==='status')).toBe(true);
 });
 it('expired payment links never remain actionable while server status is still pending',async()=>{
  show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke:async()=>({...syntheticBankSession('pending'),intent_expired:true,upi_intent:{phonepe_url:'phonepe://pay?synthetic=1'}}),readiness:async()=>null}} onboarding/>);
  await screen.findByText('Verification link expired. Check status before trying again.',{exact:true});expect(screen.queryByRole('button',{name:'PhonePe'})).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Verify with ₹1'})).not.toBeInTheDocument();
 });
 it.each(['en','hi','te'])('OTP-first, retry, cancelled and expired onboarding messages exist in %s',async lang=>{
  for(const text of ['Step 1: Verify your phone','Verify phone & continue','Retry secure setup','Secure registration is temporarily unavailable. Please try again later.','Bank account confirmed for registration.','Bank verification cancelled','Bank verification expired','Verification link expired. Check status before trying again.'])expect(i18n.exists(`worker.${text.replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_|_$/g,'')}`,{lng:lang})).toBe(true);
 });
 it('an empty old current response never enables onboarding payment',async()=>{
  show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke:async()=>({session:null}),readiness:async()=>null}} onboarding/>);
  await screen.findByText('UPI bank verification is temporarily unavailable. Please add your bank account manually.',{exact:true});expect(screen.queryByRole('button',{name:'Verify with ₹1'})).not.toBeInTheDocument();
 });
 it('web shows only provider QR without requiring an Android app or deriving a payee',async()=>{
  const qr='iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';const invoke=vi.fn(async()=>({...syntheticBankSession('pending'),upi_intent:{encoded_qr_code:qr,intent_url:'upi://pay?synthetic=1'}}));
  show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke,readiness:async()=>null}} onboarding/>);
  fireEvent.click(await screen.findByRole('button',{name:'Scan QR code'}));expect(screen.getByRole('img',{name:'UPI verification QR code'})).toHaveAttribute('src',`data:image/png;base64,${qr}`);
  expect(screen.getByRole('button',{name:'Other UPI apps'})).toBeDisabled();expect(invoke).toHaveBeenCalledTimes(2);
 });
 it.each([['cancelled','Bank verification cancelled'],['expired','Bank verification expired']])('shows truthful %s without another charge or confirmation',async(state,label)=>{
  show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke:async()=>syntheticBankSession(state),readiness:async()=>null}} onboarding/>);
  await screen.findByText(label,{exact:true});expect(screen.queryByRole('button',{name:'Verify with ₹1'})).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Confirm bank account'})).not.toBeInTheDocument();
 });
 it('onboarding unavailable has manual alternative text, never finish-registration-first guidance',async()=>{
  show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={makeBankReviewTransport('disabled')} onboarding/>);
  await screen.findByText('UPI bank verification is temporarily unavailable. Please add your bank account manually.',{exact:true});expect(screen.queryByRole('button',{name:'Verify with ₹1'})).not.toBeInTheDocument();
 });
 it('payment button starts disabled, only consent enables it',async()=>{const calls:any[]=[];show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={makeBankReviewTransport('pending',calls)}/>);const pay=await screen.findByRole('button',{name:'Verify with ₹1'});expect(pay).toBeDisabled();fireEvent.click(screen.getByRole('checkbox',{name:BANK_CONSENT_TEXT}));expect(pay).toBeEnabled();fireEvent.click(pay);await screen.findByText('Verification pending',{exact:true});expect(calls.filter(c=>c.action==='create')).toHaveLength(1);expect(screen.queryByRole('button',{name:'Verify with ₹1'})).not.toBeInTheDocument();});
 it('resume checks current session, with no creation or automatic confirmation',async()=>{const invoke=vi.fn(async()=>syntheticBankSession('pending'));show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke,readiness:async()=>null}}/>);await screen.findByText('Verification pending',{exact:true});invoke.mockClear();fireEvent(window,new Event('focus'));await waitFor(()=>expect(invoke).toHaveBeenCalledWith({action:'status',session_id:syntheticBankSession().session_id}));expect(invoke.mock.calls.every(([b]:any)=>b.action==='status')).toBe(true);});
 it('disabled feature hides recommended action without losing scan/manual',async()=>{show(<BankSetupOptions accountId={REVIEW_ACCOUNT} transport={makeBankReviewTransport('disabled')}/>);fireEvent.click(screen.getByRole('button',{name:'Verify Bank Account Using UPI — Recommended'}));await screen.findByText('UPI bank verification is temporarily unavailable. You can use the existing bank options.',{exact:true});expect(screen.queryByRole('button',{name:'Verify Bank Account Using UPI — Recommended'})).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Scan Bank Passbook'})).toBeEnabled();expect(screen.getByRole('button',{name:'Enter Bank Details Manually'})).toBeEnabled();});
 it('server retry refusal hides further payment actions',async()=>{const invoke=vi.fn(async(body:any)=>body.action==='retry'?{error:{code:'retry_not_safe'}}:{...syntheticBankSession('failed'),refund_status:'confirmed_no_payment'});show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke,readiness:async()=>null}}/>);const retry=await screen.findByRole('button',{name:'Start another verification'});fireEvent.click(screen.getByRole('checkbox',{name:BANK_CONSENT_TEXT}));fireEvent.click(retry);await screen.findByText('Payment outcome unknown. Check the same session; do not pay again.');expect(screen.queryByRole('button',{name:'Start another verification'})).not.toBeInTheDocument();});
 it('pending bank does not block registration options',()=>{show(<BankSetupOptions/>);fireEvent.click(screen.getByRole('button',{name:'Verify Bank Account Using UPI — Recommended'}));expect(screen.getByText('Finish registration, then verify your bank in Payment Details. You can continue working.',{exact:true})).toBeInTheDocument();});
 it('account confirmation is unticked and cannot run before worker affirmation',async()=>{show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={makeBankReviewTransport('awaiting_confirmation')}/>);const confirm=await screen.findByRole('button',{name:'Confirm bank account'});expect(confirm).toBeDisabled();fireEvent.click(screen.getByRole('checkbox',{name:'I confirm this is the bank account I intend to use.'}));fireEvent.click(confirm);await screen.findByText('Bank account updated. Payout readiness is checked separately.',{exact:true});});
 it('held amount and server reasons appear without paid claim or work block',async()=>{show(<BankVerificationReadiness accountId={REVIEW_ACCOUNT} transport={makeBankReviewTransport('pending')}/>);await screen.findByText('₹1,234.50',{exact:true});expect(screen.getByText('Your earnings are safe in your Didi Now account. Complete your bank verification to receive eligible payouts. You can continue working.',{exact:true})).toBeInTheDocument();expect(screen.getByText('Bank registration pending',{selector:'li'})).toBeInTheDocument();expect(screen.queryByText('Paid',{exact:true})).not.toBeInTheDocument();});
 it.each(['en','hi','te'])('all new consent/status/readiness text exists in %s',async lang=>{await i18n.changeLanguage(lang);show(<BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={makeBankReviewTransport('pending')}/>);await waitFor(()=>expect(screen.getAllByRole('button').length).toBeGreaterThan(0));const key=BANK_CONSENT_TEXT.replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_|_$/g,'');expect(i18n.exists(`worker.${key}`,{lng:lang})).toBe(true);const label=i18n.t('worker.Verify_with_1',{lng:lang});expect(screen.getByRole('button',{name:String(label)})).toBeDisabled();});
});
