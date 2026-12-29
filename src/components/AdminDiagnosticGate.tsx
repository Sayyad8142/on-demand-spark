import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/authContextValue';
import { supabase } from '@/integrations/supabase/client';

/** Presentation gate only; each RPC/endpoint must still enforce its own Admin permission. */
export default function AdminDiagnosticGate({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const access = useQuery({
    queryKey: ['admin-diagnostic-access', userId],
    enabled: !!userId && !loading,
    retry: false,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data: verified, error: authError } = await supabase.auth.getUser();
      if (authError || verified.user?.id !== userId || signal.aborted) return false;
      const { data, error } = await supabase.rpc('is_admin').abortSignal(signal);
      if (error) throw error;
      return data === true && !signal.aborted;
    },
  });
  if (loading || (userId && access.isPending)) return <p>Checking diagnostic access…</p>;
  if (!userId || access.data !== true) return <p>Admin sign-in required. Diagnostic access denied.</p>;
  return <>{children}</>;
}