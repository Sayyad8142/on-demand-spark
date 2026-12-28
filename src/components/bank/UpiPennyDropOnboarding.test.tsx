import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {UpiPennyDropPanel} from './UpiPennyDropPanel';
import {SignupBankOnboarding} from './SignupBankOnboarding';
import {makeBankReviewTransport,makeOnboardingReviewTransport,makeUpiPennyDropReviewTransport,REVIEW_ACCOUNT} from '@/lib/bankVerificationReview';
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
describe('signup with three bank options',()=>{
 const start=(scenario:'upd_ready'|'upd_mismatch'|'upd_disabled',calls:OnboardingAction[],upd:UpdAction[]=[],onCompleted=vi.fn())=>show(<SignupBankOnboarding accountId={REVIEW_ACCOUNT} applicant={applicant} onboardingApi={makeOnboardingReviewTransport(calls)} verificationApi={makeBankReviewTransport('disabled')} upiPennyDropApi={makeUpiPennyDropReviewTransport(scenario,upd)} onCompleted={onCompleted}/>);
 it('offers QR, UPI ID and bank account, with no skip',async()=>{
  start('upd_ready',[]);
  expect(await screen.findByRole('button',{name:/Scan UPI QR Code/})).toBeInTheDocument();expect(screen.getByRole('button',{name:/Enter UPI ID/})).toBeInTheDocument();expect(screen.getByRole('button',{name:/Add Bank Account/})).toBeInTheDocument();
  expect(screen.queryByText(/Skip/i)).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Verify Now'})).not.toBeInTheDocument();
 });
 it('the existing ₹1 UPI app verification stays reachable where that service is switched on',async()=>{
  show(<SignupBankOnboarding accountId={REVIEW_ACCOUNT} applicant={applicant} onboardingApi={makeOnboardingReviewTransport([])} verificationApi={makeBankReviewTransport('pending',[],true)} upiPennyDropApi={makeUpiPennyDropReviewTransport('upd_ready')} intentOption onCompleted={vi.fn()}/>);
  fireEvent.click(await screen.findByRole('button',{name:/Verify Bank Account Using UPI/}));
  expect(await screen.findByTestId('bank-verification-panel')).toBeInTheDocument();
 });
 it('a confirmed sandbox account never reaches Step 3 or registration',async()=>{
  const calls:OnboardingAction[]=[];const upd:UpdAction[]=[];const done=vi.fn();start('upd_ready',calls,upd,done);
  fireEvent.click(await screen.findByRole('button',{name:/Enter UPI ID/}));
  await waitFor(()=>expect(screen.getByRole('checkbox',{name:UPD_CONSENT_TEXT})).toBeDisabled());
  fireEvent.change(screen.getByLabelText('UPI ID',{exact:true}),{target:{value:'success@upi'}});fireEvent.click(screen.getByRole('checkbox',{name:UPD_CONSENT_TEXT}));fireEvent.click(verify());
  await screen.findByText('Bank details found. Please check and confirm.',{exact:true});
  fireEvent.click(screen.getByRole('checkbox',{name:'I confirm this is the bank account I intend to use.'}));fireEvent.click(screen.getByRole('button',{name:'Confirm bank account'}));
  await screen.findByText('Sandbox bank verified — not usable for registration or payouts',{exact:true});
  expect(upd.map(b=>b.action)).toEqual(['current','create','confirm']);
  expect(screen.getByText('Step 2 of 3',{exact:true})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Complete registration'})).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Save & Continue'})).not.toBeInTheDocument();
  expect(calls.every(b=>!['complete','save_manual','confirm_manual'].includes(b.action))).toBe(true);expect(done).not.toHaveBeenCalled();
  // The manual route stays open from the same screen.
  fireEvent.click(screen.getByRole('button',{name:'Add bank account manually'}));expect(await screen.findByTestId('signup-manual-form')).toBeInTheDocument();
 });
 it('with UPI ID verification unavailable, valid manual details still complete registration',async()=>{
  const calls:OnboardingAction[]=[];const done=vi.fn();start('upd_disabled',calls,[],done);
  fireEvent.click(await screen.findByRole('button',{name:/Scan UPI QR Code/}));
  await screen.findByText('UPI ID verification is temporarily unavailable. Please add your bank account manually.',{exact:true});
  fireEvent.click(screen.getByRole('button',{name:'Add bank account manually'}));
  await screen.findByTestId('signup-manual-form');
  for(const [label,value] of [['Account holder name','Synthetic Worker'],['Bank account number','001234567890'],['Confirm account number','001234567890'],['IFSC code','TEST0000001'],['Bank name','Synthetic Bank']])fireEvent.change(screen.getByLabelText(label),{target:{value}});
  fireEvent.click(screen.getByRole('button',{name:'Save & Continue'}));
  fireEvent.click(await screen.findByRole('button',{name:'Complete registration'}));
  await waitFor(()=>expect(done).toHaveBeenCalled());
  const complete=calls.at(-1) as Record<string,unknown>;
  expect(complete).toMatchObject({action:'complete',session_id:null,manual_candidate_id:expect.any(String)});
  expect(JSON.stringify(complete)).not.toMatch(/001234567890|upi|vpa/i);
 });
});
