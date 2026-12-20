import { useEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { createGuidePlayer, defaultGuideEngines, type SpeechEngine, type GuideState } from '@/lib/availabilityVoice';
import { getWorkState } from '@/lib/workStateStore';
import { isSafeToInterrupt } from '@/lib/workSafety';
import { subscribeCriticalOperations } from '@/lib/criticalOperations';
import { SMART_PAYOUT_CANDIDATE, type SmartPayout } from '@/lib/smartPayout';
import { smartText, type SmartLanguage } from '@/i18n/smartPayoutMessages';
export function payoutGuidance(s: SmartPayout, lang: SmartLanguage) {
  const t = (k: Parameters<typeof smartText>[0], values?: Record<string,string|number>) => smartText(k, lang, values);
  if (s.plan === 'upi_instant') return `${t('upiHelp')} ${t('instantLeft', { n: s.instant_opportunities_remaining })}`;
  if (s.plan === 'upi_daily') return `${t('upi_daily')}. ${t('weeklyLeft', { n: s.bookings_before_weekly })} ${t('upgradeHelp')}`;
  if (s.plan === 'upi_weekly') return `${t('upi_weekly')}. ${t('upgradeHelp')}`;
  if (s.plan === 'bank_daily') return `${t('bankHelp')} ${t('bankQualifier')}`;
  return t(s.bank_status === 'checking' ? 'checking' : 'missing');
}
/** Tap-only; no generated audio, channel edits, notifications or recording. */
export function useSmartPayoutVoice(s: SmartPayout | undefined, lang: SmartLanguage, account: string, engines?: SpeechEngine[]) {
  const [state, setState] = useState<GuideState>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const player = useRef<ReturnType<typeof createGuidePlayer> | null>(null);
  const data = useRef(s); data.current = s;
  const safe = () => document.visibilityState !== 'hidden' && (SMART_PAYOUT_CANDIDATE || isSafeToInterrupt(getWorkState()));
  useEffect(() => {
    const stop = () => player.current?.stop();
    stop(); setMessage(null);
    const hide = () => { if (document.visibilityState === 'hidden') stop(); };
    let offOffer = () => {};
    let disposed = false;
    // Loading the real coordinator initializes Auth; never do that in the isolated build.
    if (!SMART_PAYOUT_CANDIDATE) void import('@/services/bookingAlertCoordinator').then(({ onNewAlert }) => { if (!disposed) offOffer = onNewAlert(stop); });
    const offCritical = subscribeCriticalOperations(() => { if (!isSafeToInterrupt(getWorkState())) stop(); });
    const events = ['bookingAccepted', 'bookingStarted', 'startOtpPending', 'bookingAlertReceived'];
    events.forEach(e => window.addEventListener(e, stop));
    document.addEventListener('visibilitychange', hide);
    const native = Capacitor.isNativePlatform() ? App.addListener('appStateChange', ({ isActive }) => { if (!isActive) stop(); }) : null;
    return () => { disposed = true; stop(); offOffer(); offCritical(); events.forEach(e => window.removeEventListener(e, stop)); document.removeEventListener('visibilitychange', hide); void native?.then(h => h.remove()); };
  }, [lang, account, s?.plan]);
  const toggle = () => {
    if (player.current?.getState() !== 'idle' && player.current) { player.current.stop(); return; }
    if (!s || !safe()) { setMessage(smartText('audioBusy', lang)); return; }
    setMessage(null);
    if (!player.current) player.current = createGuidePlayer(engines ?? defaultGuideEngines(), setState, () => ({ en: payoutGuidance(data.current!, 'en'), hi: payoutGuidance(data.current!, 'hi'), te: payoutGuidance(data.current!, 'te') }));
    void player.current.play(lang).then(result => { if (result === 'unavailable') setMessage(smartText('audioUnavailable', lang)); if (result === 'fallback_english') setMessage(smartText('audioFallback', lang)); });
  };
  return { state, message, toggle };
}
