import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
const h=vi.hoisted(()=>({legacy:vi.fn()}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:{id:'own'}})}));
vi.mock('@/hooks/useWorkerPayouts',()=>({useWorkerPayouts:h.legacy}));
vi.mock('@/components/payouts/hybrid/PayoutProgrammeSummary',()=>({PayoutProgrammeSummary:()=>null}));
vi.mock('@/components/payouts/hybrid/EarningsHistorySection',()=>({EarningsHistorySection:()=>null}));
vi.mock('@/components/payouts/hybrid/PayoutHistorySection',()=>({PayoutHistorySection:()=> <section id="payout-history">Own payout history</section>}));
import Earnings from './Earnings';
it('opens authoritative history without fetching the unused full legacy payout ledger',()=>{
 render(<MemoryRouter><Earnings historyOnly/></MemoryRouter>);expect(screen.getByText('Own payout history')).toBeInTheDocument();expect(h.legacy).not.toHaveBeenCalled();
});
