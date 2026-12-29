import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {UpiPennyDropPanel} from './UpiPennyDropPanel';
import {SignupBankOnboarding} from './SignupBankOnboarding';
import {makeBankReviewTransport,makeOnboardingReviewTransport,makeUpiPennyDropReviewTransport,REVIEW_ACCOUNT} from '@/lib/bankVerificationReview';
import type {VerificationAction} from '@/lib/bankVerification';
import {UPD_CONSENT_TEXT,type UpdAction} from '@/lib/upiPennyDrop';
import {displayText} from '@/i18n/display';
import i18n from '@/i18n/config';
import type {OnboardingAction} from '@/lib/workerBankOnboarding';
const show=(ui:React.ReactNode)=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>{ui}</QueryClientProvider>);
afterEach(async()=>{cleanup();sessionStorage.clear();await i18n.changeLanguage('en');});
const applicant={fullName:'Synthetic Worker',services:['maid'],community:'synthetic'};
const photo=new File(['x'],'qr.png',{type:'image/png'});
const verify=()=>screen.getByRole('button',{name:'Verify UPI ID'});
describe('UPI ID verification screen',()=>{
 it('a scanned personal QR fills only the UPI ID; nothing is sent before consent',async()=>{
  const calls:UpdAction[]=[];const readQr=vi.fn(async()=>({text:'upi://pay?pa=success@upi&pn=Someone&am=1',error:null}));
  show(<UpiPennyDropPanel accountId={REVIEW_ACCOUNT} registeredName="Synthetic Worker" method="qr" transport={makeUpiPennyDropReviewTransport('upd_ready',calls)} readQr={readQr} onManual={vi.fn()}/>);
  await waitFor(()=>expect(verify()).toBeDisabled());
  fireEvent.change(screen.getByTestId('upi-qr-gallery'),{target:{files:[photo]}});
  await screen.findByText('UPI ID read from the QR code. Please check it.',{exact:true});
  expect(screen.getByLabelText('UPI ID',{exact:true})).toHaveValue('success@upi');
  expect(verify()).toBeDisabled();expect(calls.map(c=>c.action)).toEqual(['current']);
  fireEvent.click(screen.getByRole('checkbox',{name:UPD_CONSENT_TEXT}));
  expect(verify()).toBeEnabled();
  // Editing the UPI ID withdraws consent.
  fireEvent.change(screen.getByLabelText('UPI ID',{exact:true}),{target:{value:'success@up'}});expect(verify()).toBeDisabled();
  fireEvent.change(screen.getByLabelText('UPI ID',{exact:true}),{target:{value:'success@upi'}});
  fireEvent.click(screen.getByRole('checkbox',{name:UPD_CONSENT_TEXT}));fireEvent.click(verify());
  await screen.findByText('Bank details found. Please check and confirm.',{exact:true});
  expect(screen.getByTestId('upi-penny-drop-bank')).toHaveTextContent('XXXX7890');expect(screen.getByText('Name matches your registration.',{exact:true})).toBeInTheDocument();
  expect(calls.filter(c=>c.action==='create')).toHaveLength(1);
 });
 it('shop, damaged and unreadable codes fill nothing',async()=>{
  for(const [text,message] of [['upi://pay?pa=shop@bank&mc=5411','This looks like a shop QR code. Scan your personal UPI QR code.'],['upi://pay?pa=bad id','This QR code does not contain a valid UPI ID.'],[null,'Could not read a UPI QR code. Try a clearer photo or enter your UPI ID.'],['https://example.invalid','Could not read a UPI QR code. Try a clearer photo or enter your UPI ID.']] as const){
   show(<UpiPennyDropPanel accountId={REVIEW_ACCOUNT} registeredName="Synthetic Worker" method="qr" transport={makeUpiPennyDropReviewTransport('upd_ready')} readQr={async()=>({text,error:null})} onManual={vi.fn()}/>);
   fireEvent.change(screen.getByTestId('upi-qr-gallery'),{target:{files:[photo]}});await screen.findByText(message,{exact:true});
   expect(screen.getByLabelText('UPI ID',{exact:true})).toHaveValue('');cleanup();}
 });
 it('typed UPI IDs are validated as they are entered',async()=>{
  show(<UpiPennyDropPanel accountId={REVIEW_ACCOUNT} registeredName="Synthetic Worker" method="id" transport={makeUpiPennyDropReviewTransport('upd_ready')} onManual={vi.fn()}/>);
  expect(screen.queryByTestId('upi-qr-gallery')).not.toBeInTheDocument();
  const field=screen.getByLabelText('UPI ID',{exact:true});fireEvent.change(field,{target:{value:'worker'}});
  expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid UPI ID.');expect(field).toHaveAttribute('aria-invalid','true');
  fireEvent.change(field,{target:{value:'worker@okbank'}});expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('UPI ID format is valid. It is not verified yet.',{exact:true})).toBeInTheDocument();
 });
 it('Verify stays disabled until the server reports readiness, with a manual route',async()=>{
  const onManual=vi.fn();show(<UpiPennyDropPanel accountId={REVIEW_ACCOUNT} registeredName="Synthetic Worker" method="id" transport={makeUpiPennyDropReviewTransport('upd_disabled')} onManual={onManual}/>);
  await screen.findByText('UPI ID verification is temporarily unavailable. Please add your bank account manually.',{exact:true});
  fireEvent.change(screen.getByLabelText('UPI ID',{exact:true}),{target:{value:'success@upi'}});
  expect(verify()).toBeDisabled();expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Add bank account manually'}));expect(onManual).toHaveBeenCalled();
 });
 it('a name mismatch is flagged at once and cannot be confirmed',async()=>{
  show(<UpiPennyDropPanel accountId={REVIEW_ACCOUNT} registeredName="Synthetic Worker" method="id" transport={makeUpiPennyDropReviewTransport('upd_mismatch')} onManual={vi.fn()}/>);
  await waitFor(()=>expect(screen.getByRole('checkbox',{name:UPD_CONSENT_TEXT})).toBeDisabled());
  fireEvent.change(screen.getByLabelText('UPI ID',{exact:true}),{target:{value:'success@upi'}});fireEvent.click(screen.getByRole('checkbox',{name:UPD_CONSENT_TEXT}));fireEvent.click(verify());
  expect(await screen.findByTestId('upi-name-mismatch')).toHaveTextContent('Name mismatch: the bank account holder name does not match your registered name.');
  expect(screen.getByTestId('upi-penny-drop-bank')).toHaveTextContent('Different Person');
  expect(screen.queryByRole('button',{name:'Confirm bank account'})).not.toBeInTheDocument();
 });
 it('every screen message is translated in Hindi and Telugu',async()=>{
  for(const lang of ['hi','te']){await i18n.changeLanguage(lang);for(const text of ['Scan UPI QR Code','Enter UPI ID','Verify UPI ID',UPD_CONSENT_TEXT,'Name mismatch: the bank account holder name does not match your registered name.','Sandbox bank verified — not usable for registration or payouts'])expect(displayText(text)).not.toBe(text);}
 });
});
describe('optional signup preserves payment isolation',()=>{
 const start=(scenario:'upd_ready'|'upd_mismatch'|'upd_disabled',calls:OnboardingAction[],upd:UpdAction[]=[],onCompleted=vi.fn())=>show(<SignupBankOnboarding accountId={REVIEW_ACCOUNT} applicant={applicant} onboardingApi={makeOnboardingReviewTransport(calls)} verificationApi={makeBankReviewTransport('disabled')} upiPennyDropApi={makeUpiPennyDropReviewTransport(scenario,upd)} readBankPolicy={async()=>({bankRequired:false})} onCompleted={onCompleted}/>);
 it('offers scan, manual and explicit Skip, not UPI ID/QR registration',async()=>{const upd:UpdAction[]=[];start('upd_ready',[],upd);await screen.findByRole('button',{name:/^Scan Bank Passbook/});expect(screen.getByRole('button',{name:/^Enter Bank Details Manually/})).toBeEnabled();expect(await screen.findByRole('button',{name:'Skip for Now'})).toBeEnabled();expect(screen.queryByRole('button',{name:/Scan UPI QR Code|Enter UPI ID/})).not.toBeInTheDocument();expect(upd).toEqual([]);});
 it('obsolete intentOption cannot enable a payment option',async()=>{const verification:VerificationAction[]=[];show(<SignupBankOnboarding accountId={REVIEW_ACCOUNT} applicant={applicant} onboardingApi={makeOnboardingReviewTransport()} verificationApi={makeBankReviewTransport('pending',verification,true)} intentOption onCompleted={vi.fn()}/>);await screen.findByRole('button',{name:/^Scan Bank Passbook/});expect(screen.queryByTestId('bank-verification-panel')).not.toBeInTheDocument();expect(verification).toEqual([]);});
 it('sandbox transport cannot create or complete a real registration',async()=>{const calls:OnboardingAction[]=[];const upd:UpdAction[]=[];const done=vi.fn();start('upd_ready',calls,upd,done);await screen.findByRole('button',{name:/^Enter Bank Details Manually/});expect(upd).toEqual([]);expect(calls.every(b=>!['complete','save_manual','confirm_manual'].includes(b.action))).toBe(true);expect(done).not.toHaveBeenCalled();expect(screen.queryByRole('button',{name:'Complete registration'})).not.toBeInTheDocument();});
 it('unavailable UPI still permits secure manual candidate completion',async()=>{const calls:OnboardingAction[]=[];const done=vi.fn();start('upd_disabled',calls,[],done);fireEvent.click(await screen.findByRole('button',{name:/^Enter Bank Details Manually/}));await screen.findByTestId('signup-manual-form');for(const [label,value] of [['Account holder name','Synthetic Worker'],['Bank account number','001234567890'],['Confirm account number','001234567890'],['IFSC code','TEST0000001'],['Bank name','Synthetic Bank']])fireEvent.change(screen.getByLabelText(label),{target:{value}});fireEvent.click(screen.getByRole('button',{name:'Save & Continue'}));fireEvent.click(await screen.findByRole('button',{name:'Complete registration'}));await waitFor(()=>expect(done).toHaveBeenCalled());const complete=calls.at(-1) as Record<string,unknown>;expect(complete).toMatchObject({action:'complete',session_id:null,manual_candidate_id:expect.any(String)});expect(JSON.stringify(complete)).not.toMatch(/001234567890|upi|vpa/i);});
});
