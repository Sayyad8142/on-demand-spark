import { useState, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';
import { getPushService } from '@/services/push';
import { syncTokenToBackend, getPushHealthSnapshot } from '@/lib/pushToken';
import { captureStartupLifetime } from '@/lib/startupSession';

export function usePushRegister() {
  const [registeredToken, setRegisteredToken] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  const registerPush = async (): Promise<string> => {
    setIsRegistering(true);

    try {
      const pushService = getPushService();

      if (!pushService.isSupported()) {
        throw new Error('Push notifications not supported on this platform');
      }

      console.log('📱 Requesting push notification permission...');
      const hasPermission = await pushService.requestPermission();
      if (!hasPermission) {
        throw new Error('Push notification permission denied');
      }

      console.log('✅ Permission granted, getting token...');
      const token = await pushService.getToken();
      if (!token) {
        throw new Error('Failed to get push token');
      }

      console.log('✅ Notification token received');

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('No authenticated user');
      }

      // Single source of truth: delegate ALL token writes to syncTokenToBackend.
      // Token registration never claims actual notification delivery.
      const synced = await syncTokenToBackend(token, user.id, 'usePushRegister');
      if (!synced) {
        throw new Error('Failed to sync token to backend');
      }
      if (Capacitor.isNativePlatform() && !(await getPushHealthSnapshot(user.id)).isHealthy) {
        throw new Error('Notification registration could not be verified');
      }

      console.log('✅ Token registered via syncTokenToBackend (single writer)');

      setRegisteredToken(token);
      setLastSyncTime(new Date());
      return token;

    } catch (error) {
      console.error('❌ Push registration error:', error);
      throw error;
    } finally {
      setIsRegistering(false);
    }
  };

  const checkRegistrationStatus = useCallback(async (): Promise<{
    isRegistered: boolean;
    token: string | null;
  }> => {
    setRegisteredToken(null);
    setLastSyncTime(null);
    const scope=captureStartupLifetime();
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return { isRegistered: false, token: null };
      }
      const health = await getPushHealthSnapshot(user.id);
      if (!scope.current() || !health.isHealthy) return { isRegistered: false, token: null };
      const token=Capacitor.isNativePlatform()?health.localToken:health.backendToken;
      if(!token)return {isRegistered:false,token:null};
      setRegisteredToken(token);
      return {isRegistered:true,token};
    } catch (error) {
      console.error('Error checking registration status:', error);
      return { isRegistered: false, token: null };
    }
  }, []);

  return {
    registerPush,
    checkRegistrationStatus,
    registeredToken,
    isRegistering,
    lastSyncTime,
  };
}
