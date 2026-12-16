import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getCurrentBackendUrl } from '@/lib/initSupabase';
import { DIRECT_SUPABASE_URL, PRODUCTION_ANON_KEY } from '@/lib/constants';

/** Public Pay After Service flag; all operational configuration stays private. */
export function usePayAfterServiceEnabled(): boolean {
  const { data } = useQuery({
    queryKey: ['app_config', 'enable_pay_after_service'],
    queryFn: async () => {
      let raw: any = undefined;
      let rowUpdatedAt: string | undefined;
      let source = 'direct_rpc';
      let fetchError: any = null;

      try {
        const res = await fetch(`${DIRECT_SUPABASE_URL}/rest/v1/rpc/get_public_app_config`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: PRODUCTION_ANON_KEY,
            Authorization: `Bearer ${PRODUCTION_ANON_KEY}`,
            'Cache-Control': 'no-cache',
          },
          body: '{}',
        });
        if (res.ok) {
          const row = await res.json();
          raw = row?.enable_pay_after_service;
          rowUpdatedAt = typeof row?.updated_at === 'string' ? row.updated_at : undefined;
        } else {
          fetchError = `HTTP ${res.status}`;
        }
      } catch (error) {
        fetchError = error;
      }

      if (raw === undefined) {
        source = 'proxy_rpc';
        // Cast only until Stage A is deployed and generated database types refresh.
        const { data: proxyData, error: proxyError } = await (supabase as any).rpc('get_public_app_config');
        raw = proxyData?.enable_pay_after_service;
        rowUpdatedAt = typeof proxyData?.updated_at === 'string' ? proxyData.updated_at : undefined;
        if (proxyError) fetchError = proxyError;
      }

      const enabled = raw === true || raw === 'true' || raw === 1;
      console.log('[PayAfterServiceFlag]', {
        source,
        backendUrl: getCurrentBackendUrl(),
        enabled,
        rowUpdatedAt,
        fetchError,
      });
      return enabled;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });
  return data === true;
}
