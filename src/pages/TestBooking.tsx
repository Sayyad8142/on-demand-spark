import { useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, Bell, CheckCircle2, FlaskConical, Loader2, RotateCcw, CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/hooks/useAuth';
import { usePracticeSafety } from '@/hooks/usePracticeSafety';
import { newPractice, PRACTICE_BOOKING, practiceSeconds, practiceTransition } from '@/lib/practiceBooking';
import { PracticeNotifications, sendPracticePush, shouldClearRestoredSession, shouldRestorePractice, practiceFailureFromNative, type PracticePushFailure } from '@/lib/practiceNotification';
import { practiceText } from '@/i18n/practice';

export default function TestBooking() {
  useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const guest = localStorage.getItem('guest_mode') === 'true';
  const safety = usePracticeSafety(user?.id, guest);
  const [state, dispatch] = useReducer(practiceTransition, undefined, () => newPractice(`practice-${crypto.randomUUID()}`, Date.now()));
  const [now, setNow] = useState(Date.now());
  const [otp, setOtp] = useState('');
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState<PracticePushFailure | null>(null);
  const [starting, setStarting] = useState(false);
  const actionLock = useRef(false);
  const lastMode = useRef<'push' | 'local'>('push');
  const text = practiceText;
  const seconds = practiceSeconds(state.expiresAt, now);

  useEffect(() => {
    const timer = setInterval(() => { const time = Date.now(); setNow(time); dispatch({ type: 'tick', now: time }); }, 500);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!safety.checking && !safety.safe && !['intro', 'completed', 'rejected', 'expired'].includes(state.step)) {
      dispatch({ type: 'blocked' });
      if (Capacitor.getPlatform() === 'android') void PracticeNotifications.cancel().catch(() => undefined);
    }
  }, [safety.safe, safety.checking, state.step]);
  useEffect(() => {
    if (!['sending', 'waiting'].includes(state.step) || Capacitor.getPlatform() !== 'android') return;
    const poll = async () => {
      try { const evidence = await PracticeNotifications.getState(); dispatch({ type: 'device', ...evidence, now: Date.now() }); } catch { /* No evidence is not a passed check. */ }
    };
    void poll();
    const timer = setInterval(() => { void poll(); }, 1000);
    return () => clearInterval(timer);
  }, [state.step]);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; if (Capacitor.getPlatform() === 'android') void PracticeNotifications.cancel().catch(() => undefined); }; }, []);

  // Cold start from the native practice alert's Accept: restore only for the same login,
  // only after the real-work check passes, then clear the native session.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || Capacitor.getPlatform() !== 'android' || safety.checking || !user?.id) return;
    restored.current = true;
    void (async () => {
      try {
        const native = await PracticeNotifications.getState();
        if (!shouldClearRestoredSession(native)) return;
        try {
          if (!shouldRestorePractice(native, user.id, Date.now())) return;
          if (!(await safety.refresh())) { dispatch({ type: 'blocked' }); return; }
          dispatch({ type: 'restore', id: native.id, received: native.received, overlay: native.overlay, now: Date.now() });
        } finally { void PracticeNotifications.cancel().catch(() => undefined); }
      } catch { /* No restore without native evidence. */ }
    })();
  }, [safety, user?.id]);

  const act = async (action: Parameters<typeof dispatch>[0]) => {
    if (actionLock.current) return;
    actionLock.current = true;
    try {
      if (!(await safety.refresh())) { dispatch({ type: 'blocked' }); return; }
      dispatch(action); setOtp('');
    } finally { actionLock.current = false; }
  };
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android' || failure !== 'permission') return;
    let alive = true;
    const recheck = async () => {
      try {
        const current = await PracticeNotifications.checkNotificationState();
        if (!alive) return;
        if (current.enabled) { setFailure(null); setNotice(''); }
        else { const reason = practiceFailureFromNative(current.reason); setFailure(reason); setNotice(text(reason)); }
      } catch { if (alive) { setFailure('setup'); setNotice(text('setup')); } }
    };
    const visible = () => { if (document.visibilityState === 'visible') void recheck(); };
    document.addEventListener('visibilitychange', visible);
    const listener = App.addListener('appStateChange', ({ isActive }) => { if (isActive) void recheck(); });
    return () => { alive = false; document.removeEventListener('visibilitychange', visible); void listener.then(handle => handle.remove()); };
  }, [failure, text]);
  const openSettings = async () => {
    try { if ((await PracticeNotifications.openNotificationSettings()).opened) return; } catch { /* Older native version cannot open practice settings. */ }
    setFailure('setup'); setNotice(text('setup'));
  };
  const reset = async () => {
    if (Capacitor.getPlatform() === 'android') await PracticeNotifications.cancel().catch(() => undefined);
    dispatch({ type: 'reset', id: `practice-${crypto.randomUUID()}`, now: Date.now() });
    setOtp(''); setNotice(''); setFailure(null);
  };
  const begin = async (push: boolean, retry = false) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setStarting(true); setNotice(''); setFailure(null);
    let attemptId = state.id;
    try {
      if (push && !navigator.onLine) { setFailure('offline'); setNotice(text('offline')); return; }
      if (!(await safety.refresh())) {
        if (push && !navigator.onLine) { setFailure('offline'); setNotice(text('offline')); return; }
        dispatch({ type: 'blocked' }); return;
      }
      lastMode.current = push ? 'push' : 'local';
      attemptId = retry ? `practice-${crypto.randomUUID()}` : state.id;
      if (retry) {
        if (Capacitor.getPlatform() === 'android') await PracticeNotifications.cancel();
        dispatch({ type: 'reset', id: attemptId, now: Date.now() });
        setOtp('');
      }
      if (!push) { dispatch({ type: 'local_alert', now: Date.now() }); return; }
      dispatch({ type: 'sending', now: Date.now() });
      const result = await sendPracticePush({ id: attemptId, expiresAt: Date.now() + 60000, userId: user?.id, tokenStatus: safety.worker?.fcm_token_status ?? null });
      if (!mounted.current) return;
      if ('reason' in result) { dispatch({ type: result.reason === 'delivery_unknown' ? 'unknown_send' : 'failed_send', id: attemptId }); setFailure(result.reason); setNotice(text(result.reason)); }
      else dispatch({ type: 'sent', id: attemptId });
    } catch {
      if (mounted.current) { dispatch({ type: 'unknown_send', id: attemptId }); setFailure('delivery_unknown'); setNotice(text('delivery_unknown')); }
    } finally { setStarting(false); actionLock.current = false; }
  };
  const again = () => { void begin(lastMode.current === 'push', true); };
  const details = ['accepted', 'start_otp', 'in_progress', 'complete_otp'].includes(state.step);
  const terminal = ['rejected', 'expired', 'blocked'].includes(state.step);

  return <div className="min-h-screen bg-background pb-12">
    <header className="border-b border-border safe-area-pt"><div className="max-w-lg mx-auto flex items-center gap-3 px-4 py-4">
      <Button variant="ghost" size="icon" aria-label={text('home')} onClick={() => navigate('/home')}><ArrowLeft className="h-5 w-5" /></Button>
      <div><h1 className="font-bold text-lg flex items-center gap-2"><FlaskConical className="h-5 w-5 text-primary" />{text('title')}</h1><p className="text-xs text-muted-foreground">{text('practiceOnly')}</p></div>
    </div></header>
    <main className="max-w-lg mx-auto px-4 py-6 space-y-6">
      <p className="border-l-4 border-primary pl-3 text-sm text-muted-foreground">{text('noMoney')}</p>
      {state.step === 'intro' && <section className="space-y-4">
        <h2 className="font-semibold text-xl">{text('ready')}</h2>
        <Button className="w-full min-h-12" disabled={starting || safety.checking || !safety.safe} onClick={() => void begin(true)}>
          {starting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Bell className="h-4 w-4 mr-2" />}{text(starting ? 'sending' : 'send')}
        </Button>
        {notice && <><p role="alert" className="text-sm text-destructive break-words">{notice}</p>{failure === 'permission' && <Button variant="outline" onClick={() => void openSettings()}>{text('openSettings')}</Button>}<Button variant="outline" disabled={starting || safety.checking || !safety.safe} onClick={again}><RotateCcw className="h-4 w-4 mr-2" />{text('again')}</Button></>}
        {(!safety.safe || safety.checking) && <p className="text-sm text-muted-foreground">{text(safety.checking ? 'checking' : !navigator.onLine ? 'offline' : 'busy')}</p>}
        <Button variant="outline" className="w-full min-h-12" disabled={starting || safety.checking || !safety.safe} onClick={() => void begin(false)}>{text('local')}</Button>
        <p className="text-xs text-muted-foreground">{text('localNote')}</p>
      </section>}
      {['sending', 'waiting'].includes(state.step) && <section className="space-y-4" aria-live="polite">
        {state.step === 'sending' && <Loader2 className="h-7 w-7 animate-spin text-primary" />}
        <h2 className="text-xl font-semibold">{text(state.step === 'sending' ? 'sending' : state.checks.received === 'passed' ? 'received' : state.checks.sent === 'passed' ? 'requested' : 'waiting')}</h2>
        <p className="text-sm text-muted-foreground">{text('receiptWait')}</p><p className="text-2xl font-semibold">{seconds}s</p>
        {notice && <p role="alert" className="text-sm text-destructive">{notice}</p>}
      </section>}
      {state.step === 'alert' && <section className="border border-border rounded-lg overflow-hidden" aria-label={text('alert')}>
        <div className="p-4 flex justify-between items-center gap-3 border-b border-border"><div><h2 className="font-bold text-lg">{text('title')}</h2><p className="text-xs font-semibold text-primary">{text('practiceOnly')}</p></div><span className="font-semibold tabular-nums">{seconds}s</span></div>
        <div className="p-5 space-y-4"><h3 className="font-bold text-xl">{text('maidService')}</h3><p className="text-sm text-muted-foreground">{text('instant')} • {PRACTICE_BOOKING.propertyType}</p>
          <div className="grid grid-cols-2 gap-4"><div><p className="text-xs text-muted-foreground">{text('amount')}</p><p className="text-3xl font-bold">₹{PRACTICE_BOOKING.amount}</p></div><div><p className="text-xs text-muted-foreground">{text('tower')} • {text('flat')}</p><p className="text-2xl font-bold break-words">{PRACTICE_BOOKING.tower} • {PRACTICE_BOOKING.flat}</p></div></div>
          <p className="font-semibold">{PRACTICE_BOOKING.community}</p>
          <Progress value={seconds / 60 * 100} className="h-2" />
          <div className="grid grid-cols-2 gap-3"><Button variant="outline" className="min-h-12" onClick={() => void act({ type: 'reject', now: Date.now() })}>{text('reject')}</Button><Button className="min-h-12" onClick={() => void act({ type: 'accept', now: Date.now() })}>{text('accept')}</Button></div>
        </div>
      </section>}
      {details && <section className="space-y-5">
        <div className="flex justify-between items-center gap-3"><div><h2 className="text-xl font-bold">{text('details')}</h2><p className="text-xs font-semibold text-primary">{text('practiceOnly')}</p></div><span className="text-sm text-primary font-semibold">{text(['accepted', 'start_otp'].includes(state.step) ? 'acceptedStatus' : 'inProgress')}</span></div>
        <dl className="divide-y divide-border">{[
          ['service', text('maidService')], ['community', PRACTICE_BOOKING.community], ['tower', PRACTICE_BOOKING.tower], ['flat', PRACTICE_BOOKING.flat],
          ['propertyType', PRACTICE_BOOKING.propertyType], ['bookingType', text('instant')], ['customer', PRACTICE_BOOKING.customer], ['amount', `₹${PRACTICE_BOOKING.amount}`],
        ].map(([key, value]) => <div key={key} className="flex justify-between gap-3 py-3"><dt className="text-muted-foreground">{text(key)}</dt><dd className="font-semibold text-right break-words">{value}</dd></div>)}</dl>
        {state.step === 'accepted' && <><p className="rounded-md bg-primary/10 p-3 text-sm">{text('startOtpCode')}: <strong className="text-lg tracking-widest">{PRACTICE_BOOKING.startOtp}</strong></p><Button className="w-full min-h-12" onClick={() => void act({ type: 'start_otp' })}>{text('start')}</Button></>}
        {state.step === 'in_progress' && <><p role="status" className="text-primary font-semibold">{text('startedSuccess')}</p><Button className="w-full min-h-12" onClick={() => void act({ type: 'complete_otp' })}>{text('complete')}</Button></>}
        {['start_otp', 'complete_otp'].includes(state.step) && <div className="space-y-4 border-t border-border pt-4"><h3 className="font-semibold">{text(state.step === 'start_otp' ? 'start' : 'complete')}</h3><p className="text-sm">{text(state.step === 'start_otp' ? 'startOtpCode' : 'completeOtpCode')}: <strong className="tracking-widest">1234</strong></p>
          <InputOTP maxLength={4} value={otp} onChange={setOtp} aria-label={text('otp')} containerClassName="justify-center"><InputOTPGroup>{[0, 1, 2, 3].map(index => <InputOTPSlot key={index} index={index} className="h-14 w-14 text-xl" />)}</InputOTPGroup></InputOTP>
          {state.wrongOtp && <p role="alert" className="text-sm text-destructive">{text('wrongOtp')}</p>}
          <Button className="w-full min-h-12" disabled={otp.length !== 4} onClick={() => void act({ type: 'verify', code: otp })}>{text('verify')}</Button>
        </div>}
      </section>}
      {state.step === 'completed' && <section className="space-y-4 text-center py-4">
        <CheckCircle2 className="h-14 w-14 text-primary mx-auto" /><h2 className="text-2xl font-bold">{text('success')}</h2>
        <p className="text-sm text-muted-foreground">{text('successBody')}</p><Button className="w-full min-h-12" onClick={() => void reset()}>{text('done')}</Button>
      </section>}
      {terminal && <section className="space-y-4 text-center py-4">
        <CircleHelp className="h-12 w-12 text-muted-foreground mx-auto" /><h2 className="text-2xl font-bold">{text(state.step)}</h2>
        <p className="text-sm text-muted-foreground">{text(state.step === 'blocked' ? 'busy' : 'retryBody')}</p>
        {state.step === 'blocked' && <Button className="w-full min-h-12" onClick={() => navigate('/home')}>{text('home')}</Button>}
        <Button variant="outline" className="w-full min-h-12" disabled={starting || safety.checking || !safety.safe} onClick={again}><RotateCcw className="h-4 w-4 mr-2" />{text('again')}</Button>
      </section>}
    </main>
  </div>;
}
