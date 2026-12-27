import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {SignupBankSetup} from './SignupBankSetup';
import {BANK_CONSENT_TEXT} from '@/lib/bankVerification';
import {makeBankReviewTransport,REVIEW_ACCOUNT} from '@/lib/bankVerificationReview';
import i18n from '@/i18n/config';
const show=(props:Partial<React.ComponentProps<typeof SignupBankSetup>>={})=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><SignupBankSetup scan={<p>Scanner controls</p>} fields={<p>Manual fields</p>} onLater={()=>{}} {...props}/></QueryClientProvider>);
afterEach(async()=>{cleanup();sessionStorage.clear();await i18n.changeLanguage('en');});
describe('signup bank choices',()=>{
 it('does not expose any forms until selected and manual mode excludes scanning',()=>{show();expect(screen.queryByText('Manual fields')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Enter Bank Details Manually'}));expect(screen.getByText('Manual fields')).toBeInTheDocument();expect(screen.queryByText('Scanner controls')).not.toBeInTheDocument();});
 it('scan mode opens the existing scanner and editable fields only',()=>{show();fireEvent.click(screen.getByRole('button',{name:'Scan Bank Passbook'}));expect(screen.getByText('Scanner controls')).toBeInTheDocument();expect(screen.getByText('Manual fields')).toBeInTheDocument();expect(screen.queryByTestId('bank-verification-panel')).not.toBeInTheDocument();});
 it('signed-out signup cannot create verification or forge a worker',()=>{show();fireEvent.click(screen.getByRole('button',{name:'Verify Bank Account Using UPI — Recommended'}));expect(screen.getByTestId('onboarding-verification-unavailable')).toBeInTheDocument();expect(screen.getByRole('button',{name:'Verify with ₹1'})).toBeDisabled();expect(screen.queryByText('Manual fields')).not.toBeInTheDocument();});
 it.each(['upi','scan','manual'] as const)('Verify Later remains available in %s',mode=>{const later=vi.fn();show({onLater:later});fireEvent.click(screen.getByRole('button',{name:({upi:'Verify Bank Account Using UPI — Recommended',scan:'Scan Bank Passbook',manual:'Enter Bank Details Manually'})[mode]}));fireEvent.click(screen.getByRole('button',{name:'Verify Later'}));expect(later).toHaveBeenCalledTimes(1);});
 it('simulated app return checks server state, then explicit confirmation supplies approved masked details',async()=>{
  const actions:any[]=[];const approved=vi.fn();show({accountId:REVIEW_ACCOUNT,transport:makeBankReviewTransport('pending',actions),simulated:true,onApproved:approved});
  fireEvent.click(screen.getByRole('button',{name:'Verify Bank Account Using UPI — Recommended'}));
  const pay=await screen.findByRole('button',{name:'Verify with ₹1'});expect(pay).toBeDisabled();fireEvent.click(screen.getByRole('checkbox',{name:BANK_CONSENT_TEXT}));fireEvent.click(pay);fireEvent.click(pay);
  const app=await screen.findByRole('button',{name:'PhonePe'});expect(actions.filter(x=>x.action==='create')).toHaveLength(1);fireEvent.click(app);expect(approved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Complete simulated payment and return'}));
  const confirm=await screen.findByRole('button',{name:'Confirm bank account'});expect(confirm).toBeDisabled();expect(approved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox',{name:'I confirm this is the bank account I intend to use.'}));fireEvent.click(confirm);
  await waitFor(()=>expect(approved).toHaveBeenCalled());expect(approved.mock.calls[0][0]).toMatchObject({state:'applied',masked:'XXXX7890',holder:'Synthetic Worker'});expect(actions.some(x=>x.action==='status')).toBe(true);
 });
 it.each(['en','hi','te'])('new signup and simulation instructions are translated in %s',async lang=>{
  await i18n.changeLanguage(lang);for(const text of ['Verify Later','Choose another bank option','Simulation only — no money is charged and no bank account is changed.','Complete simulated payment and return'])expect(i18n.exists(`worker.${text.replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_|_$/g,'')}`,{lng:lang})).toBe(true);
 });
});