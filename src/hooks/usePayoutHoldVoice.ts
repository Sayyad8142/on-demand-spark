import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { createGuidePlayer, defaultGuideEngines, type GuideLang, type GuideState } from '@/lib/availabilityVoice';
import { isSafeToInterrupt } from '@/lib/workSafety';
import { getWorkState } from '@/lib/workStateStore';
import { subscribeCriticalOperations } from '@/lib/criticalOperations';
import { UPI_HOLD_TRANSLATIONS } from '@/i18n/upiOnboardingMessages';

/** Tap-only display guidance. Booking alerts and ongoing work always win. */
export function usePayoutHoldVoice(accountId: string, lang: GuideLang, enabled: boolean) {
  const [state, setState] = useState<GuideState>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const player = useRef<ReturnType<typeof createGuidePlayer> | null>(null);
  useEffect(() => {
    const stop = () => player.current?.stop();
    stop(); setMessage(null);
    let disposed = false; let offOffer = () => {};
    void import('@/services/bookingAlertCoordinator').then(({ onNewAlert }) => { if (!disposed) offOffer = onNewAlert(stop); });
    const offCritical = subscribeCriticalOperations(() => { if (!isSafeToInterrupt(getWorkState())) stop(); });
    const events = ['bookingAccepted', 'bookingStarted', 'startOtpPending', 'bookingAlertReceived'];
    events.forEach(e => window.addEventListener(e, stop));
    const hide = () => { if (document.visibilityState === 'hidden') stop(); };
    document.addEventListener('visibilitychange', hide);
    const native = Capacitor.isNativePlatform() ? App.addListener('appStateChange', ({ isActive }) => { if (!isActive) stop(); }) : null;
    return () => { disposed = true; stop(); offOffer(); offCritical(); events.forEach(e => window.removeEventListener(e, stop)); document.removeEventListener('visibilitychange', hide); void native?.then(h => h.remove()); };
  }, [accountId, lang, enabled]);
  const toggle = () => {
    if (player.current && player.current.getState() !== 'idle') { player.current.stop(); return; }
    if (!enabled || document.visibilityState === 'hidden' || !isSafeToInterrupt(getWorkState())) { setMessage('Audio is paused while a booking needs your attention.'); return; }
    setMessage(null);
    if (!player.current) player.current = createGuidePlayer(defaultGuideEngines(), setState, UPI_HOLD_TRANSLATIONS);
    void player.current.play(lang).then(result => { if (result === 'unavailable') setMessage('Audio is unavailable on this phone. Please read the guidance.'); if (result === 'fallback_english') setMessage('This language voice is unavailable. Playing English guidance.'); });
  };
  return { state, message, toggle };
}