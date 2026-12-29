import { createRoot } from "react-dom/client";
import "./index.css";
import { initializeStorageCache, isStorageInitialized, getStorageCacheDebug } from "./lib/capacitorStorage";
import { Capacitor } from '@capacitor/core';

// CRITICAL: Initialize storage cache BEFORE importing anything that uses Supabase
// This ensures the session is loaded into memory before Supabase client is created
const bootstrap = async () => {
  // WORKER_REVIEW_BOOTSTRAP_BEGIN — stripped before production dependency discovery.
  // Offline review boots no auth, Firebase, telemetry or production financial transport.
  const isolatedSignupReview = !Capacitor.isNativePlatform() && (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.startsWith('id-preview--')) && new URLSearchParams(location.search).get('bank-signup-review') === '1';
  if (import.meta.env.MODE === 'bank-verification-review' || isolatedSignupReview) {
    window.fetch = async () => { throw new Error('Offline bank review: network disabled'); };
    const [{ default: Review }, { QueryClient, QueryClientProvider }, { restoreWorkerLanguage }] = await Promise.all([import('./pages/BankVerificationReview'), import('@tanstack/react-query'), import('./i18n/config')]);
    await restoreWorkerLanguage();
    const root = document.getElementById('root');
    if (root) createRoot(root).render(<QueryClientProvider client={new QueryClient()}><Review /></QueryClientProvider>);
    return;
  }
  // Isolated preview must not restore real sessions, start telemetry, warm data or sync preferences.
  if (import.meta.env.MODE === 'smart-payout-candidate') {
    const [{ default: Candidate }, { QueryClient, QueryClientProvider }] = await Promise.all([
      import('./pages/SmartPayoutCandidate'), import('@tanstack/react-query'),
    ]);
    const root = document.getElementById('root');
    if (root) createRoot(root).render(<QueryClientProvider client={new QueryClient()}><Candidate /></QueryClientProvider>);
    return;
  }
  // WORKER_REVIEW_BOOTSTRAP_END
  console.log('🚀 Bootstrap starting...');
  console.log('📱 Platform:', Capacitor.getPlatform());
  console.log('📱 Is Native:', Capacitor.isNativePlatform());

  // Fresh Android launch: discard old WebView sessions before auth is imported.
  // Native Application has already cleared old background identity and offers.
  if (Capacitor.isNativePlatform()) {
    const { prepareFreshWorkerBrowser } = await import('./lib/freshWorkerLaunch');
    await prepareFreshWorkerBrowser();
  }
  
  // Step 1: Initialize storage cache first (loads session from Preferences into memory)
  try {
    await initializeStorageCache();
    const storageDebug = getStorageCacheDebug();
    console.log('✅ Storage initialized:', storageDebug);
    
    if (storageDebug.hasSession) {
      console.log('✅ Session found in storage cache');
    } else {
      console.log('ℹ️ No session in storage cache - user may need to login');
    }
  } catch (e) {
    console.error('❌ Storage initialization failed:', e);
  }
  
  // Crash capture + real installed version (local only, never blocks start-up).
  import("./lib/bootTelemetry").then(({ startBootTelemetry }) => startBootTelemetry()).catch(() => {});

  // Storage is ready, so the app code can start downloading and parsing now,
  // in parallel with the language files, instead of waiting for them to finish.
  const appModule = import("./App.tsx");
  appModule.catch(() => {}); // the awaited use below reports a failure

  // Step 2: Now dynamically import i18n (may depend on storage)
  const { default: i18n, restoreWorkerLanguage } = await import("./i18n/config");
  // Keep backend notification language in step with the app language (fire-and-forget).
  import("./lib/notificationLanguageSync").then(({ startNotificationLanguageSync }) => startNotificationLanguageSync()).catch(() => {});
  
  // Helper to ensure i18n is initialized
  const waitForI18n = (): Promise<void> => {
    if (i18n.isInitialized) return Promise.resolve();
    return new Promise((resolve) => {
      i18n.on('initialized', () => resolve());
    });
  };
  
  await waitForI18n();
  await restoreWorkerLanguage();
  console.log('✅ i18n initialized');
  
  // Step 3: NOW import App (which imports Supabase client)
  // At this point, storage cache has the session loaded
  const { default: App } = await appModule;
  
  console.log('✅ App imported, storage status:', isStorageInitialized());

  // Connection details are logged in the background; they never delay the first screen.
  import("./config/env").then(({ getSupabaseUrl, debugConnectionCheck }) => {
    console.log('🔗 RESOLVED_SUPABASE_URL:', getSupabaseUrl());
    debugConnectionCheck();
  }).catch(() => {});

  // Warm the community-type registry (apartment vs villa) in the background.
  // Cached in localStorage so booking popups can resolve villas synchronously.
  // A saved copy newer than six hours is reused instead of being downloaded at every open.
  import("./lib/communityTypes").then(({ warmCommunityTypes }) => {
    warmCommunityTypes().catch(() => {});
  });

  const root = document.getElementById("root");
  if (root) createRoot(root).render(<App />);
};

bootstrap().catch((error) => {
  console.error('❌ Bootstrap failed:', error);
  // Show error UI
  const root = document.getElementById("root");
  if (root) {
    // Worker-facing: no URLs or technical details (those stay in the console log above).
    root.innerHTML = `
      <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; font-family: system-ui, sans-serif;">
        <div>
          <h1 style="font-size: 20px; font-weight: 700; margin-bottom: 20px;">Something went wrong. Please try again.</h1>
          <button id="startup-retry" type="button" style="min-height: 48px; padding: 0 28px; border-radius: 12px; border: 0; background: #e11d48; color: #fff; font-size: 16px; font-weight: 700;">Try Again</button>
        </div>
      </div>
    `;
    document.getElementById("startup-retry")?.addEventListener("click", () => window.location.reload());
  }
});
