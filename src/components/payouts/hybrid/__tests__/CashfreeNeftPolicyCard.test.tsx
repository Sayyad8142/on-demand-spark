import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,cleanup,fireEvent} from '@testing-library/react';
import {CashfreeNeftPolicyCard} from '../CashfreeNeftPolicyCard';
import {parseCashfreeNeftPolicy} from '@/lib/cashfreeNeftPolicy';
import {finalPolicyFixture} from '@/lib/__tests__/cashfreeNeftFixture';
import i18n from '@/i18n/config';
import {displayText} from '@/i18n/display';
afterEach(async()=>{cleanup();await i18n.changeLanguage('en');});
describe('final payout display',()=>{
 it.each(['en','hi','te'])('shows server completed-booking progression and distinct balances in %s',async lang=>{await i18n.changeLanguage(lang);const p=parseCashfreeNeftPolicy(finalPolicyFixture())!;render(<CashfreeNeftPolicyCard policy={p} onAddBank={vi.fn()}/>);expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow','3');for(const label of ['Total unpaid earnings','On Hold','Pending Payout','Processing','Paid','Failed'])expect(screen.getByText(displayText(label),{exact:true})).toBeInTheDocument();expect(screen.getByText(displayText('{{count}} of 5 instant payout bookings completed.',{count:3}))).toBeInTheDocument();expect(screen.queryByText(/10.*instant|withdraw/i)).toBeNull();});
 it('failure does not roll progress backwards',()=>{const p=parseCashfreeNeftPolicy(finalPolicyFixture({balances_inr:{on_hold:0,pending_immediate:0,pending_daily:0,processing:0,failed_unpaid:375,paid:400,total_unpaid:375}}))!;render(<CashfreeNeftPolicyCard policy={p} onAddBank={vi.fn()}/>);expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow','3');});
 it('fifth completion replaces indicator with daily message',()=>{const p=parseCashfreeNeftPolicy(finalPolicyFixture({lifetime_eligible_completed_bookings:5,first_five_completed:5,remaining_first_five_opportunities:0,next_booking_payout_classification:'daily'}))!;render(<CashfreeNeftPolicyCard policy={p} onAddBank={vi.fn()}/>);expect(screen.queryByRole('progressbar')).toBeNull();expect(screen.getByText('Daily payouts at 8 PM.')).toBeInTheDocument();});
 it('existing workers never see a fresh first-five offer',()=>{const p=parseCashfreeNeftPolicy(finalPolicyFixture({cohort:'existing',remaining_first_five_opportunities:0,next_booking_payout_classification:'grandfathered'}))!;render(<CashfreeNeftPolicyCard policy={p} onAddBank={vi.fn()}/>);expect(screen.queryByTestId('first-five-policy')).toBeNull();});
 it('missing bank shows Add action and hold explanation',()=>{const add=vi.fn();const p=parseCashfreeNeftPolicy(finalPolicyFixture({bank_submission_status:'not_added',execution_ready:false,masked_account_number:null}))!;render(<CashfreeNeftPolicyCard policy={p} onAddBank={add}/>);fireEvent.click(screen.getByRole('button',{name:'Add Bank Account'}));expect(add).toHaveBeenCalledOnce();expect(screen.getByText('Your earnings stay On Hold until you add your bank account.')).toBeInTheDocument();});
});
