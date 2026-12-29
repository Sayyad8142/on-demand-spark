import {afterEach,describe,it,expect,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
const h=vi.hoisted(()=>({v2:null as unknown}));
vi.mock('@/lib/payoutV2Status',async original=>({...await original<typeof import('@/lib/payoutV2Status')>(),readMyPayoutV2Status:async()=>h.v2}));
vi.mock('@/hooks/useWorkerEarnedTotals',()=>({useWorkerEarnedTotals:()=>({data:{today:100,total:1000,week:400,month:800},isError:false})}));
import {PayoutProgrammeSummary} from '../PayoutProgrammeSummary';
import {parsePayoutV2Status} from '@/lib/payoutV2Status';
import {finalPolicyFixture} from '@/lib/__tests__/cashfreeNeftFixture';
afterEach(()=>cleanup());
function show(){render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><PayoutProgrammeSummary accountId="synthetic" client={{getSummary:async()=>null} as never}/></MemoryRouter></QueryClientProvider>);}
describe('final programme integration',()=>{
 it('uses authoritative final payload, complete earned periods and no legacy daily slot count',async()=>{h.v2=parsePayoutV2Status({payout_policy:finalPolicyFixture()});show();expect(await screen.findByTestId('cashfree-neft-policy')).toBeInTheDocument();expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow','3');expect(screen.getByTestId('earned-periods')).toHaveTextContent('This week₹400');expect(screen.queryByTestId('instant-completed')).toBeNull();});
 it('legacy reply never advertises the new first-five allowance',async()=>{h.v2={executionEnabled:false,totals:{paid:400,processing:0,held:212,pending:212,failed:0,unpaid:212},bankEligible:false,holdReason:null,payoutMode:'held',successfulInstantCount:2,reservedCount:0,instantLimit:10,remainingAllowance:8};show();await screen.findByTestId('payout-programme-summary');expect(screen.queryByRole('progressbar')).toBeNull();expect(await screen.findByRole('button',{name:'Add Bank Account'})).toBeInTheDocument();});
});
