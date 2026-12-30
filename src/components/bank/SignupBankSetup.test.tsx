import {afterEach,describe,it,expect,vi} from 'vitest';
import {useState} from 'react';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {SignupBankSetup} from './SignupBankSetup';
import i18n from '@/i18n/config';
import {displayText} from '@/i18n/display';
afterEach(async()=>{cleanup();await i18n.changeLanguage('en');});
describe('final optional bank choices',()=>{
 it.each(['en','hi','te'])('available instant verification is first, shows the caller panel and keeps both fallbacks in %s',async lang=>{
  await i18n.changeLanguage(lang);
  render(<SignupBankSetup required instantAvailable instant={<p>Instant panel</p>} scan={<p>Scanner</p>} fields={<p>Editable bank fields</p>}/>);
  const options=screen.getAllByRole('button');expect(options[0]).toHaveAttribute('data-testid','bank-option-bulkpe');expect(options[0]).toHaveTextContent(displayText('Instant Verification'));
  expect(options[0]).not.toHaveTextContent(displayText('Currently unavailable'));expect(options[0]).toHaveTextContent(displayText('Verify using ₹1 UPI payment.'));
  expect(screen.queryByText('Instant panel')).toBeNull();fireEvent.click(options[0]);expect(screen.getByText('Instant panel')).toBeInTheDocument();expect(screen.queryByText('Editable bank fields')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:displayText('Choose another bank option')}));fireEvent.click(screen.getByTestId('bank-option-manual'));expect(screen.getByText('Editable bank fields')).toBeInTheDocument();expect(screen.getByText('Instant panel')).not.toBeVisible();
 });
 it('keeps one mounted instant panel across option switches so its request latches survive',()=>{
  let mounts=0;const Panel=()=>{useState(()=>{mounts++;});return <p>Instant panel</p>;};
  render(<SignupBankSetup required instantAvailable instant={<Panel/>} scan={null} fields={null}/>);
  for(let i=0;i<3;i++){fireEvent.click(screen.getByTestId('bank-option-bulkpe'));expect(screen.getByText('Instant panel')).toBeVisible();fireEvent.click(screen.getByRole('button',{name:displayText('Choose another bank option')}));}
  expect(mounts).toBe(1);
 });
 it('reopens a verification the server already holds exactly once',()=>{
  const view=render(<SignupBankSetup required instantAvailable resumeInstant instant={<p>Instant panel</p>} scan={null} fields={null}/>);expect(screen.getByText('Instant panel')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:displayText('Choose another bank option')}));view.rerender(<SignupBankSetup required instantAvailable resumeInstant instant={<p>Instant panel</p>} scan={null} fields={null}/>);expect(screen.getByText('Instant panel')).not.toBeVisible();
 });
 it.each(['en','hi','te'])('unavailable registration verification never starts a request and keeps both fallbacks in %s',async lang=>{
  await i18n.changeLanguage(lang);const invoke=vi.fn();const later=vi.fn();
  render(<SignupBankSetup required transport={{invoke,readiness:async()=>null}} scan={<p>Scanner</p>} fields={<p>Editable bank fields</p>}/>);
  fireEvent.click(screen.getByTestId('bank-option-bulkpe'));
  expect(screen.getByRole('status')).toHaveTextContent(displayText('Instant verification is temporarily unavailable. No payment was requested.'));
  expect(screen.queryByRole('checkbox')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:displayText('Choose another bank option')}));fireEvent.click(screen.getByTestId('bank-option-manual'));
  expect(screen.getByText('Editable bank fields')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:displayText('Choose another bank option')}));
  fireEvent.click(screen.getByTestId('bank-option-bulkpe'));
  fireEvent.click(screen.getByRole('button',{name:displayText('Choose another bank option')}));fireEvent.click(screen.getByTestId('bank-option-scan'));
  expect(screen.getByText('Scanner')).toBeInTheDocument();
  expect(invoke).not.toHaveBeenCalled();expect(later).not.toHaveBeenCalled();
 });
 it.each(['en','hi','te'])('shows scan first, manual and explicit Skip with no verification in %s',async lang=>{
  await i18n.changeLanguage(lang);const invoke=vi.fn();const later=vi.fn();render(<SignupBankSetup accountId="synthetic" transport={{invoke,readiness:async()=>null}} scan={<p>Scanner</p>} fields={<p>Editable bank fields</p>} onLater={later}/>);
  const scan=screen.getByRole('button',{name:new RegExp(displayText('Scan Passbook'))});const manual=screen.getByRole('button',{name:new RegExp(displayText('Enter Bank Details'))});
  expect(scan.compareDocumentPosition(manual)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByTestId('bank-verification-panel')).toBeNull();fireEvent.click(scan);expect(screen.getByText('Scanner')).toBeInTheDocument();expect(screen.getByText('Editable bank fields')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:displayText('Skip for Now')}));expect(later).toHaveBeenCalledOnce();expect(invoke).not.toHaveBeenCalled();
 });
 it('disabled choices cannot start scanning or skipping',()=>{const later=vi.fn();render(<SignupBankSetup disabled scan={null} fields={null} onLater={later}/>);for(const b of screen.getAllByRole('button'))expect(b).toBeDisabled();expect(later).not.toHaveBeenCalled();});
});
