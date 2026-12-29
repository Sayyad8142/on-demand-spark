import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { triggerAutomaticPushRepair } from '@/services/pushRepairCoordinator';

export function useAutoPushRepair(userId: string | undefined) {
  const previousUserIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!userId || !Capacitor.isNativePlatform()) {
      previousUserIdRef.current = undefined;
      return;
    }

    const source = previousUserIdRef.current === userId ? 'session-restored' : 'login-detected';
    previousUserIdRef.current = userId;

    console.log(`🔐 [PushAutoRepair] ${source}: auth ready for user ${userId}`);
    void triggerAutomaticPushRepair(userId, source);
  }, [userId]);

  useEffect(() => {
    if (!userId || !Capacitor.isNativePlatform()) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        console.log('📱 [PushAutoRepair] foreground detected, re-checking push health');
        void triggerAutomaticPushRepair(userId, 'foreground-visible');
      }
    };

    const handleOnline = () => {
      console.log('🌐 [PushAutoRepair] network reconnected, re-checking push health');
      void triggerAutomaticPushRepair(userId, 'network-online');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    let disposed = false;
    let nativeListener: { remove: () => Promise<void> | void } | null = null;
    const setupNativeListener = async () => {
      if (!Capacitor.isNativePlatform()) return;

      const handle = await CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          console.log('📱 [PushAutoRepair] native app resume detected');
          void triggerAutomaticPushRepair(userId, 'native-app-resume');
        }
      });
      if (disposed) void handle.remove(); else nativeListener = handle;
    };

    void setupNativeListener().catch(() => {});

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      nativeListener?.remove?.();
    };
  }, [userId]);
}