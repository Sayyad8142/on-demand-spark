import { useCallback, useEffect, useState, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { ACTIVE_WORK_STATUSES } from '@/lib/workSafety';
import { startReadLoop } from '@/lib/readLoop';
import { assertOnline, boundedRead } from '@/lib/requestTimeout';
import { captureStartupScope } from '@/lib/startupSession';
// Read only. Do not use profile auto-heal or any booking mutation in training.
export function usePracticeSafety(userId: string | undefined, guest: boolean) {
  const localGuest = guest && !userId;
  const [safe, setSafe] = useState(localGuest);
  const [checking, setChecking] = useState(!localGuest);
  const [worker, setWorker] = useState<{ id: string; fcm_token_status: string | null } | null>(null);
  const [workerOwner, setWorkerOwner] = useState<string | null>(null);
  const flight = useRef<{ userId: string; pending: Promise<boolean> } | null>(null);
  const failed = useRef(false);
  const refresh = useCallback(async (): Promise<boolean> => {
    if (localGuest) { setSafe(true); setChecking(false); return true; }
    if (!userId) { setSafe(false); setChecking(false); return false; }
    if (flight.current?.userId === userId) return flight.current.pending;
    const scope = captureStartupScope(userId);
    const pending = Promise.resolve().then(async () => {
    try {
      assertOnline(); failed.current = false;
      // The native plugin fingerprints the phone's current token; never load that token into the page.
      const columns = 'id, fcm_token_status';
      const primary = await boundedRead(() => supabase.from('workers').select(columns).eq('user_id', userId).maybeSingle(), scope.signal);
      if (primary.error) throw primary.error;
      const resolved = primary.data ? primary : await boundedRead(() => supabase.from('workers').select(columns).eq('id', userId).maybeSingle(), scope.signal);
      if (resolved.error || !resolved.data) throw new Error('Worker not found');
      const [jobs, offers] = await boundedRead(() => Promise.all([
        supabase.from('bookings').select('id').eq('worker_id', resolved.data.id).in('status', [...ACTIVE_WORK_STATUSES]).limit(1),
        supabase.from('booking_requests').select('id').eq('worker_id', resolved.data.id).eq('status', 'pending').gt('timeout_at', new Date().toISOString()).limit(1),
      ]), scope.signal);
      if (jobs.error || offers.error) throw new Error('Unable to check active work');
      if (!scope.current()) return false;
      setWorker(resolved.data);
      setWorkerOwner(userId);
      const idle = jobs.data.length === 0 && offers.data.length === 0;
      setSafe(idle); return idle;
    } catch { if (scope.current()) { failed.current = true; setSafe(false); } return false; }
    finally { if (scope.current()) setChecking(false); if (flight.current?.pending === pending) flight.current = null; }
    });
    flight.current = { userId, pending };
    return pending;
  }, [userId, localGuest]);
  useEffect(() => {
    if (!userId || localGuest) { void refresh(); return; }
    const stop = startReadLoop({ read: async () => { await refresh(); return !failed.current; }, intervalMs: 5000, events: ['practiceSafetyChanged'] });
    return stop;
  }, [refresh, localGuest, userId]);
  useEffect(() => {
    if (!userId || localGuest || workerOwner !== userId || !worker?.id) return;
    const scope = captureStartupScope(userId);
    const changed = () => { if (scope.current()) window.dispatchEvent(new Event('practiceSafetyChanged')); };
    const channel = supabase.channel(`practice-safety-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bookings', filter: `worker_id=eq.${worker.id}` }, changed)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `worker_id=eq.${worker.id}` }, changed)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'booking_requests', filter: `worker_id=eq.${worker.id}` }, changed)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'booking_requests', filter: `worker_id=eq.${worker.id}` }, changed).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [localGuest, userId, worker?.id, workerOwner]);
  return { safe: localGuest || (!!userId && workerOwner === userId && safe), checking, worker: workerOwner === userId ? worker : null, refresh };
}