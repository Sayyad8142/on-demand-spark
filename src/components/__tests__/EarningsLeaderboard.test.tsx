import { act,cleanup,fireEvent,render,screen,waitFor,within } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach,afterEach,describe,it,expect,vi } from 'vitest';
const h=vi.hoisted(()=>({rpc:vi.fn(),user:{id:'account-a'} as {id:string}|null,native:null as null|((s:{isActive:boolean})=>void),remove:vi.fn()}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:h.user})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:(...args:unknown[])=>({abortSignal:()=>h.rpc(...args)})}}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:()=>true}}));
vi.mock('@capacitor/app',()=>({App:{addListener:async(_:string,cb:typeof h.native)=>{h.native=cb;return {remove:h.remove};}}}));
import EarningsLeaderboard from '../EarningsLeaderboard';
import i18n from '@/i18n/config';
import {displayText} from '@/i18n/display';
const worker=(id:string,today:number,week:number,month:number)=>({id,full_name:id,photo_url:null,isMe:id==='A',level:'Pro',reviewCount:2,reviewAverage:4.5,jobsToday:3,earningsToday:today,earningsWeek:week,earningsMonth:month});
const result={version:1,updatedAt:'2026-12-17T12:00:00Z',workers:[worker('A',450,2850,12400),worker('B',600,2000,15000)]};
function mount(){const client=new QueryClient();return render(<QueryClientProvider client={client}><MemoryRouter><EarningsLeaderboard/></MemoryRouter></QueryClientProvider>);}
beforeEach(async()=>{vi.clearAllMocks();h.user={id:'account-a'};h.native=null;h.rpc.mockResolvedValue({data:result,error:null});await i18n.changeLanguage('en');});
afterEach(cleanup);
describe('visible earnings cards',()=>{
  it.each(['en','hi','te'])('shows all totals, jobs, and period ranking in %s',async lang=>{
    await i18n.changeLanguage(lang);mount();const personal=await screen.findByLabelText(displayText('YOU'));
    const explanation=displayText('Earnings ranking uses completed bookings in IST. Equal earnings share a rank.');
    expect(screen.getByText(explanation)).toBeVisible();
    if(lang!=='en')expect(explanation).not.toContain('Earnings ranking');
    for(const label of ['Today','This Week','This Month'])expect(within(personal).getByText(displayText(label))).toBeVisible();
    for(const amount of ['₹450','₹2,850','₹12,400'])expect(within(personal).getByText(amount)).toBeVisible();
    expect(personal).toHaveTextContent(`${displayText('Jobs Completed Today')}: 3`);
    expect(personal).toHaveTextContent(`${displayText('Earnings rank — #')}2`);
    fireEvent.click(screen.getByRole('button',{name:displayText('Weekly')}));
    expect(personal).toHaveTextContent(`${displayText('Earnings rank — #')}1`);
    expect(screen.getByRole('button',{name:displayText('Weekly')})).toHaveAttribute('aria-pressed','true');
    fireEvent.click(screen.getByRole('button',{name:displayText('Monthly')}));
    expect(personal).toHaveTextContent(`${displayText('Earnings rank — #')}2`);
    expect(within(screen.getByLabelText('B',{exact:true})).getByText('₹15,000')).toBeVisible();
    expect(h.rpc).toHaveBeenCalledTimes(1); // period changes reuse the single aggregate
  });
  it('refreshes completed jobs and Android resume, then cleans the listener',async()=>{
    const view=mount();await screen.findByLabelText('YOU');
    h.rpc.mockResolvedValue({data:{...result,workers:[{...result.workers[0],earningsToday:700}]},error:null});
    act(()=>window.dispatchEvent(new Event('bookingCompleted')));
    await waitFor(()=>expect(within(screen.getByLabelText('YOU')).getByText('₹700')).toBeVisible());
    const calls=h.rpc.mock.calls.length;act(()=>h.native?.({isActive:true}));await waitFor(()=>expect(h.rpc.mock.calls.length).toBeGreaterThan(calls));
    view.unmount();expect(h.remove).toHaveBeenCalled();
  });
  it('shows retry rather than invented zero totals after an error',async()=>{
    h.rpc.mockResolvedValue({data:null,error:{code:'PGRST202'}});mount();
    expect(await screen.findByText('Earnings are unavailable. Please retry.')).toBeVisible();
    expect(screen.queryByText('₹0')).not.toBeInTheDocument();
    h.rpc.mockResolvedValue({data:result,error:null});fireEvent.click(screen.getByRole('button',{name:'Retry'}));
    expect(await screen.findByLabelText('YOU')).toBeVisible();
  });
  it('never displays a previous account on account switch',async()=>{
    const view=mount();await screen.findByLabelText('YOU');h.user={id:'account-b'};h.rpc.mockImplementation(()=>new Promise(()=>{}));
    view.rerender(<QueryClientProvider client={new QueryClient()}><MemoryRouter><EarningsLeaderboard/></MemoryRouter></QueryClientProvider>);
    expect(screen.queryByLabelText('YOU')).not.toBeInTheDocument();
  });
  it('uses no medals and no earnings rank for zero earners',async()=>{
    h.rpc.mockResolvedValue({data:{...result,workers:[worker('A',0,0,0)]},error:null});mount();
    expect(await screen.findByLabelText('YOU')).toHaveTextContent('Not ranked');expect(screen.queryByText('🥇')).not.toBeInTheDocument();
  });
});