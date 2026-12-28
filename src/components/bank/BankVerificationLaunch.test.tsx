import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor,act} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
const h=vi.hoisted(()=>({native:vi.fn(()=>false),can:vi.fn(),launch:vi.fn(),listener:vi.fn()}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:h.native}}));
vi.mock('@capacitor/app',()=>({App:{addListener:h.listener}}));
vi.mock('@/lib/bankUpiLauncher',()=>({canLaunchBankUpi:h.can,launchBankUpi:h.launch}));
import {BankVerificationPanel} from './BankVerificationPanel';
import {syntheticBankSession,REVIEW_ACCOUNT} from '@/lib/bankVerificationReview';
const pending=()=>({...syntheticBankSession('pending'),upi_intent:{phonepe_url:'phonepe://pay?pa=synthetic',encoded_qr_code:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='}});
function show(invoke=vi.fn(async()=>pending())) {render(<QueryClientProvider client={new QueryClient()}><BankVerificationPanel accountId={REVIEW_ACCOUNT} transport={{invoke,readiness:async()=>null}}/></QueryClientProvider>);return invoke;}
beforeEach(()=>{vi.clearAllMocks();h.native.mockReturnValue(false);h.can.mockResolvedValue(true);h.launch.mockResolvedValue(true);h.listener.mockResolvedValue({remove:vi.fn()});});
afterEach(()=>{cleanup();sessionStorage.clear();});
describe('UPI app surfaces',()=>{
 it('desktop uses only returned QR; native app actions remain unavailable',async()=>{show();const app=await screen.findByRole('button',{name:'PhonePe'});expect(app).toBeDisabled();fireEvent.click(screen.getByRole('button',{name:'Scan QR code'}));const qr=screen.getByRole('img',{name:'UPI verification QR code'});expect(qr.getAttribute('src')).toBe('data:image/png;base64,'+pending().upi_intent.encoded_qr_code);expect(h.launch).not.toHaveBeenCalled();});
 it('installed app launches the exact returned link without confirming account',async()=>{h.native.mockReturnValue(true);const invoke=show();const app=await screen.findByRole('button',{name:'PhonePe'});await waitFor(()=>expect(app).toBeEnabled());fireEvent.click(app);await waitFor(()=>expect(h.launch).toHaveBeenCalledWith('phonepe://pay?pa=synthetic'));expect(invoke.mock.calls.every(([b]:any)=>['current','status'].includes(b.action))).toBe(true);expect(screen.queryByRole('button',{name:'Confirm bank account'})).not.toBeInTheDocument();});
 it('not-installed app remains disabled',async()=>{h.native.mockReturnValue(true);h.can.mockResolvedValue(false);show();const app=await screen.findByRole('button',{name:'PhonePe'});await waitFor(()=>expect(h.can).toHaveBeenCalled());expect(app).toBeDisabled();expect(h.launch).not.toHaveBeenCalled();});
 it('native resume refreshes the same backend session only',async()=>{h.native.mockReturnValue(true);const invoke=show();await screen.findByRole('button',{name:'PhonePe'});invoke.mockClear();await act(async()=>{h.listener.mock.calls.find(([name])=>name==='appStateChange')![1]({isActive:true});});await waitFor(()=>expect(invoke).toHaveBeenCalled());expect(invoke.mock.calls.every(([b]:any)=>b.action==='status')).toBe(true);});
 it('expired provider intent has neither QR nor payment app actions',async()=>{show(vi.fn(async()=>({...pending(),intent_expired:true})));await screen.findByText('Verification link expired. Check status before trying again.',{exact:true});expect(screen.queryByRole('button',{name:'PhonePe'})).not.toBeInTheDocument();expect(screen.queryByRole('button',{name:'Scan QR code'})).not.toBeInTheDocument();});
});
