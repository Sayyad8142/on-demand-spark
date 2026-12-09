import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface AutoHealWorker {
  service_types?: string[] | null;
}

/**
 * Repair only a missing service selection. Working hours are never read or
 * written here: workers must explicitly choose and save them on Availability.
 */
export function useAutoHeal(workerId: string | undefined, worker: AutoHealWorker | null) {
  const healedRef = useRef(false);

  useEffect(() => {
    if (!workerId || !worker || healedRef.current) return;
    healedRef.current = true;

    if (!worker.service_types || worker.service_types.length === 0) {
      void supabase
        .from('workers')
        .update({ service_types: ['maid'] })
        .eq('id', workerId)
        .then(
          ({ error }) => { if (error) console.warn('Could not repair the service selection:', error.message); },
          (error: unknown) => console.warn('Could not repair the service selection:', error),
        );
    }
  }, [workerId, worker]);
}
