import i18n from 'i18next';
import {finalPayoutMessages} from './finalPayoutMessages';
import {bulkpeWorkerMessages} from './bulkpeWorkerMessages';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import { mandatoryBankMessages } from './mandatoryBankMessages';
import { bankVerificationMessages } from './bankVerificationMessages';
import { upiPennyDropMessages } from './upiPennyDropMessages';
import { cancellationMessages } from './cancellationMessages';
import { upiOnboardingMessages } from './upiOnboardingMessages';
import { bankOnboardingMessages } from './bankOnboardingMessages';
import { bankScanMessages } from './bankScanMessages';
import { bankSelfServiceMessages } from './bankSelfServiceMessages';
import { serviceTrainingMessages } from './serviceTrainingMessages';
import { servicePricingMessages } from './servicePricingMessages';
import { payoutV2Messages } from './payoutV2Messages';
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';

const supported = ['en', 'hi', 'te'];
type Lazy = 'hi' | 'te';
const isolatedPayoutPreview = import.meta.env.MODE === 'smart-payout-candidate';
const saved = isolatedPayoutPreview ? null : localStorage.getItem('language');

// English ships with the first screen (it is also the fallback for any missing text).
// Hindi and Telugu are separate files inside the app, read only when that language is selected.
const fixed: Record<Lazy, Record<string, string>> = {
  hi: { App_Update_Required: 'ऐप अपडेट ज़रूरी है', Call_Support: 'सहायता के लिए कॉल करें' },
  te: { App_Update_Required: 'యాప్ అప్‌డేట్ అవసరం', Call_Support: 'సహాయం కోసం కాల్ చేయండి' },
};
const files: Record<Lazy, () => Promise<{ default: Record<string, unknown> }>> = {
  hi: () => import('./locales/hi.json'),
  te: () => import('./locales/te.json'),
};
const extras = (code: 'en' | Lazy) => ({
  ...cancellationMessages[code],
  ...upiOnboardingMessages[code], ...serviceTrainingMessages[code], ...servicePricingMessages[code], ...bankOnboardingMessages[code],
  ...bankVerificationMessages[code], ...bankSelfServiceMessages[code], ...payoutV2Messages[code], ...bankScanMessages[code], ...mandatoryBankMessages[code],
  ...upiPennyDropMessages[code], ...finalPayoutMessages[code], ...bulkpeWorkerMessages[code],
});

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: { ...en, worker: { ...en.worker, ...extras('en'), App_Update_Required: 'App Update Required', Call_Support: 'Call Support' } } },
    },
    lng: saved && supported.includes(saved) ? saved : 'en',
    supportedLngs: supported,
    returnNull: false,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    }
  });

const ready = new Set<string>(['en']);
const loading = new Map<string, Promise<boolean>>();

/**
 * Makes a language's texts available (already-loaded languages answer at once and stay in memory).
 * Returns false when the file could not be read; the app then keeps showing English and retries later.
 */
export function ensureWorkerLanguage(code: string | undefined | null): Promise<boolean> {
  // Startup modules may replace a partially initialized resource store. A loaded-file
  // hint is not enough unless the base language texts still exist.
  if (!code || !(code in files) || ready.has(code) && i18n.getResource(code, 'translation', 'nav.home')) return Promise.resolve(true);
  const running = loading.get(code);
  if (running) return running;
  const lang = code as Lazy;
  const request = files[lang]().then((mod) => {
    const base = mod.default as { worker?: Record<string, unknown> };
    // Deep merge without overwriting: texts other modules registered for this language stay in force.
    i18n.addResourceBundle(lang, 'translation', { ...base, worker: { ...base.worker, ...extras(lang), ...fixed[lang] } }, true, false);
    ready.add(lang);
    return true;
  }, () => false).finally(() => { loading.delete(code); });
  loading.set(code, request);
  return request;
}

/** Test/support helper: every language in memory. */
export async function loadAllWorkerLanguages(): Promise<void> {
  await Promise.all(Object.keys(files).map((code) => ensureWorkerLanguage(code)));
}

// Every existing `i18n.changeLanguage(code)` call first reads that language's file, then switches.
const switchLanguage = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = (async (lng?: string, callback?: Parameters<typeof switchLanguage>[1]) => {
  await ensureWorkerLanguage(lng);
  return switchLanguage(lng, callback);
}) as typeof i18n.changeLanguage;

i18n.on('languageChanged', (language) => {
  const code = supported.includes(language) ? language : 'en';
  if (!isolatedPayoutPreview) localStorage.setItem('language', code);
  document.documentElement.lang = code;
  if (!isolatedPayoutPreview && Capacitor.isNativePlatform()) void Preferences.set({ key: 'worker_language', value: code }).catch(() => {});
});
document.documentElement.lang = i18n.language;

// A language file that could not be read (web preview offline) is retried when the connection returns.
if (typeof window !== 'undefined') window.addEventListener('online', () => {
  const current = i18n.language;
  if (ready.has(current)) return;
  void ensureWorkerLanguage(current).then((ok) => { if (ok && i18n.language === current) void switchLanguage(current); });
});

/** Restore the worker's language (and its texts) before rendering the first screen. */
export async function restoreWorkerLanguage() {
  let selected = i18n.language;
  await ensureWorkerLanguage(selected);
  if (Capacitor.isNativePlatform()) {
    try {
      const { value } = await Preferences.get({ key: 'worker_language' });
      if (value && supported.includes(value)) selected = value;
    } catch { /* The local preference remains usable when native storage is unavailable. */ }
  }
  await ensureWorkerLanguage(selected);
  // A saved lazy language is already i18next's initial language. Re-apply it after
  // loading so subscribed screens render its texts instead of keeping fallback English.
  await switchLanguage(selected);
}

export default i18n;
