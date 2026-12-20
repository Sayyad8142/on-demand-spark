import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { readPayoutOnboardingConfig } from '@/lib/upiOnboarding';

/** Public collection permission is fresh display state, never persisted or a login credential. */
export function usePayoutOnboardingConfig(accountId?: string) {
  const query = useQuery({ queryKey: ['payout-onboarding-config', accountId ?? 'signed-out'], queryFn: () => readPayoutOnboardingConfig(), staleTime: 0, gcTime: 0, retry: false, refetchOnMount: 'always', refetchOnWindowFocus: true, refetchOnReconnect: true });
  const { refetch } = query;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = App.addListener('appStateChange', ({ isActive }) => { if (isActive) void refetch(); });
    return () => { void listener.then(handle => handle.remove()); };
  }, [accountId, refetch]);
  return query;
}