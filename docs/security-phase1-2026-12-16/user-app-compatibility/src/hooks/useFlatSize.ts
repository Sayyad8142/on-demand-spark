import { useState, useEffect } from 'react';
import { useProfile } from '@/contexts/ProfileContext';
import { flatSizeGate } from '@/lib/profileFlatLink';
import { fetchOwnFlatSize } from '@/lib/flatSizeClient';

/** The server derives the flat from verified Firebase identity, never a supplied ID. */
export function useFlatSize() {
  const { profile, loading: profileLoading, error: profileError, isProfileReady } = useProfile();
  const [flatSize, setFlatSize] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const gate = flatSizeGate({ profile, profileLoading, profileError, isProfileReady });
  const gateKey = gate.state === 'ready' ? `${profile?.id ?? 'unknown'}:${gate.flatId}` : gate.state;

  useEffect(() => {
    if (gate.state === 'loading') return;

    if (gate.state !== 'ready') {
      setFlatSize(null);
      setLoading(false);
      setError(gate.state === 'signed_out' ? null : gate.state);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const fetchFlatSize = async () => {
      setFlatSize(null);
      setLoading(true);
      setError(null);
      try {
        const size = await fetchOwnFlatSize(controller.signal);
        if (cancelled) return;
        if (!size) {
          setFlatSize(null);
          setError('no_flat_size');
        } else {
          setFlatSize(size);
        }
        setLoading(false);
      } catch (fetchError: any) {
        if (cancelled || controller.signal.aborted) return;
        console.error('[FlatSizeDiag]', { result: 'fetch_error', message: fetchError?.message });
        setFlatSize(null);
        setError('fetch_error');
        setLoading(false);
      }
    };

    fetchFlatSize();
    return () => { cancelled = true; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gateKey]);

  return { flatSize, loading: loading || profileLoading, error };
}
