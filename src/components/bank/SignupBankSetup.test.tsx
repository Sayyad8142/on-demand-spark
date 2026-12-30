import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {SignupBankSetup} from './SignupBankSetup';
import i18n from '@/i18n/config';
import {displayText} from '@/i18n/display';
afterEach(async()=>{cleanup();await i18n.changeLanguage('en');});
describe('final optional bank choices',()=>{
 it.each(['en','hi','te'])('unavailable registration verification never starts a request and keeps both fallbacks in %s',async lang=>{
  await i18n.changeLanguage(lang);const invoke=vi.fn();const later=vi.fn();
  render(<SignupBankSetup required transport={{invoke,readiness:async()=>null}} scan={<p>Scanner</p>} fields={<p>Editable bank fields</p>}/>);
  fireEvent.click(screen.getByTestId('bank-option-bulkpe'));
  expect(screen.getByRole('status')).toHaveTextContent(displayText('BulkPe verification is not available during registration yet. Verification has not started and no payment has been requested.'));
  expect(screen.queryByRole('checkbox')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:displayText('Enter Bank Details Manually')}));
  expect(screen.getByText('Editable bank fields')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:displayText('Choose another bank option')}));
  fireEvent.click(screen.getByTestId('bank-option-bulkpe'));
  fireEvent.click(screen.getByRole('button',{name:displayText('Scan Bank Passbook')}));
  expect(screen.getByText('Scanner')).toBeInTheDocument();
  expect(invoke).not.toHaveBeenCalled();expect(later).not.toHaveBeenCalled();
 });
 it.each(['en','hi','te'])('shows scan first, manual and explicit Skip with no verification in %s',async lang=>{
  await i18n.changeLanguage(lang);const invoke=vi.fn();const later=vi.fn();render(<SignupBankSetup accountId="synthetic" transport={{invoke,readiness:async()=>null}} scan={<p>Scanner</p>} fields={<p>Editable bank fields</p>} onLater={later}/>);
  const scan=screen.getByRole('button',{name:new RegExp(displayText('Scan Bank Passbook'))});const manual=screen.getByRole('button',{name:new RegExp(displayText('Enter Bank Details Manually'))});
  expect(scan.compareDocumentPosition(manual)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByTestId('bank-verification-panel')).toBeNull();fireEvent.click(scan);expect(screen.getByText('Scanner')).toBeInTheDocument();expect(screen.getByText('Editable bank fields')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:displayText('Skip for Now')}));expect(later).toHaveBeenCalledOnce();expect(invoke).not.toHaveBeenCalled();
 });
 it('disabled choices cannot start scanning or skipping',()=>{const later=vi.fn();render(<SignupBankSetup disabled scan={null} fields={null} onLater={later}/>);for(const b of screen.getAllByRole('button'))expect(b).toBeDisabled();expect(later).not.toHaveBeenCalled();});
});
