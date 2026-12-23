import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const h = vi.hoisted(() => ({ safe: true, play: vi.fn(), stop: vi.fn(), state: 'idle', onOffer: undefined as undefined | (() => void), critical: undefined as undefined | (() => void), visible: 'visible' }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/availabilityVoice', () => ({ defaultGuideEngines: () => [], createGuidePlayer: () => ({ play: h.play, stop: h.stop, getState: () => h.state }) }));
vi.mock('@/lib/workSafety', () => ({ isSafeToInterrupt: () => h.safe }));
vi.mock('@/lib/workStateStore', () => ({ getWorkState: () => ({}) }));
vi.mock('@/lib/criticalOperations', () => ({ subscribeCriticalOperations: (cb: () => void) => { h.critical = cb; return () => {}; } }));
vi.mock('@/services/bookingAlertCoordinator', () => ({ onNewAlert: (cb: () => void) => { h.onOffer = cb; return () => {}; } }));
import { usePayoutHoldVoice } from '../usePayoutHoldVoice';
beforeEach(() => { vi.clearAllMocks(); h.safe = true; h.state = 'idle'; h.play.mockResolvedValue('spoken'); Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); });
describe('actual payout guidance yields to work', () => {
 it('never auto-plays, only speaks after a tap', async () => { const { result } = renderHook(() => usePayoutHoldVoice('a','hi',true)); expect(h.play).not.toHaveBeenCalled(); act(() => result.current.toggle()); await waitFor(() => expect(h.play).toHaveBeenCalledWith('hi')); });
 it('does not play during critical work', () => { h.safe=false; const {result}=renderHook(()=>usePayoutHoldVoice('a','en',true)); act(()=>result.current.toggle()); expect(h.play).not.toHaveBeenCalled(); expect(result.current.message).toMatch(/booking/); });
 it('stops on native offer callback and booking events', async () => { const {result}=renderHook(()=>usePayoutHoldVoice('a','en',true)); act(()=>result.current.toggle()); h.stop.mockClear(); await waitFor(()=>expect(h.onOffer).toBeTypeOf('function')); act(()=>h.onOffer?.()); for(const e of ['bookingAccepted','bookingStarted','startOtpPending','bookingAlertReceived']) act(()=>window.dispatchEvent(new Event(e))); expect(h.stop).toHaveBeenCalledTimes(5); });
 it('stops on account/language change and navigation cleanup', () => { const {result,rerender,unmount}=renderHook(({account,lang}:{account:string;lang:'en'|'hi'})=>usePayoutHoldVoice(account,lang,true),{initialProps:{account:'a',lang:'en'}}); act(()=>result.current.toggle()); h.stop.mockClear(); rerender({account:'b',lang:'hi'}); unmount(); expect(h.stop).toHaveBeenCalled(); });
 it('stops when backgrounded', () => { const {result}=renderHook(()=>usePayoutHoldVoice('a','te',true)); act(()=>result.current.toggle()); h.stop.mockClear(); Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'}); act(()=>document.dispatchEvent(new Event('visibilitychange'))); expect(h.stop).toHaveBeenCalled(); });
 it('repeat tap stops instead of overlapping', () => { const {result}=renderHook(()=>usePayoutHoldVoice('a','en',true)); act(()=>result.current.toggle()); h.state='playing'; act(()=>result.current.toggle()); expect(h.play).toHaveBeenCalledTimes(1); expect(h.stop).toHaveBeenCalled(); });
});
