/**
 * PAYOUT_SUCCESS (Admin Panel contract): string data payout_id, amount_inr,
 * payout_type instant|daily|daily_batch, optional INR currency. On Android the native
 * PayoutSuccessNotifier is the only displayer; JS never shows it again — it only
 * refreshes payout screens. Mirrors android PayoutSuccessRules.java.
 */
export const PAYOUT_SUCCESS = "PAYOUT_SUCCESS";
export const PAYOUT_SUCCESS_EVENT = "payoutSuccess";
export const BANK_REGISTERED = "BANK_REGISTERED";
export const BANK_REGISTERED_EVENT = "bankRegistered";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AMOUNT_RE = /^\d{1,9}(\.\d{1,2})?$/;

export interface PayoutSuccess { payoutId: string; amount: string; daily: boolean }

export const isPayoutSuccess = (d: Record<string, unknown> | null | undefined) => !!d && (d.type === PAYOUT_SUCCESS || d.event === PAYOUT_SUCCESS || d.notification_type === PAYOUT_SUCCESS);
export const isBankRegistered = (d: Record<string, unknown> | null | undefined) => !!d && (d.type === BANK_REGISTERED || d.event === BANK_REGISTERED || d.notification_type === BANK_REGISTERED);

export function formatInr(raw: string): string {
  const n = Number(raw);
  const whole = Number.isInteger(n);
  return new Intl.NumberFormat("en-IN", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n);
}

export function parsePayoutSuccess(d: Record<string, unknown> | null | undefined): PayoutSuccess | null {
  if (!d || !isPayoutSuccess(d)) return null;
  const id = d.payout_id, amt = d.amount_inr, type = d.payout_type, cur = d.currency;
  if (typeof id !== "string" || !UUID_RE.test(id)) return null;
  if (typeof amt !== "string" || !AMOUNT_RE.test(amt.trim()) || Number(amt) <= 0) return null;
  if (cur != null && cur !== "" && (typeof cur !== "string" || cur.trim().toUpperCase() !== "INR")) return null;
  if (type !== "instant" && type !== "daily_batch" && type !== "daily") return null;
  return { payoutId: id.toLowerCase(), amount: formatInr(amt.trim()), daily: type === "daily_batch" || type === "daily" };
}

export function payoutSuccessText(p: PayoutSuccess, lang: string): { title: string; body: string } {
  const a = `₹${p.amount}`;
  if (lang === "hi") return { title: "भुगतान प्राप्त हुआ", body: p.daily ? `आपकी ${a} की दैनिक कमाई का सफलतापूर्वक भुगतान हो गया है।` : `${a} आपके बैंक खाते में सफलतापूर्वक प्राप्त हुए।` };
  if (lang === "te") return { title: "చెల్లింపు అందింది", body: p.daily ? `మీ రోజువారీ సంపాదన ${a} విజయవంతంగా చెల్లించబడింది.` : `${a} మీ బ్యాంకు ఖాతాలో విజయవంతంగా జమ అయింది.` };
  return { title: "Payment received", body: p.daily ? `Your daily earnings of ${a} have been paid successfully.` : `${a} received successfully in your bank account.` };
}

export function bankRegisteredText(lang: string): { title: string; body: string } {
  if (lang === "hi") return { title: "बैंक खाता पंजीकृत हुआ", body: "आपका बैंक खाता Cashfree के साथ पंजीकृत है। आपकी रुकी हुई कमाई का भुगतान अब भुगतान समय के अनुसार संसाधित किया जाएगा।" };
  if (lang === "te") return { title: "బ్యాంకు ఖాతా నమోదైంది", body: "మీ బ్యాంకు ఖాతా Cashfreeతో నమోదైంది. మీ నిలిపి ఉంచిన సంపాదన ఇప్పుడు చెల్లింపు షెడ్యూల్ ప్రకారం ప్రాసెస్ చేయబడుతుంది." };
  return { title: "Bank account registered", body: "Your bank account is registered with Cashfree. Your held earnings will now be processed according to the payout schedule." };
}

/** Admin's fixed history destination; never navigate to a payload-supplied URL. */
export const payoutTapPath = (payoutId?: string | null) =>
  payoutId && UUID_RE.test(payoutId) ? `/earnings/payouts?payout=${payoutId.toLowerCase()}` : "/earnings/payouts";

declare global {
  interface Window { __pendingPayoutNavigation?: unknown }
}

/** Native may deliver before React mounts. Consume validated, memory-only navigation once. */
export function takePendingPayoutNavigation(): { screen: "payouts"; payoutId: string } | null {
  const pending = window.__pendingPayoutNavigation;
  delete window.__pendingPayoutNavigation;
  if (!pending || typeof pending !== "object") return null;
  const { screen, payoutId } = pending as Record<string, unknown>;
  if (screen !== "payouts" || typeof payoutId !== "string" || !UUID_RE.test(payoutId)) return null;
  return { screen: "payouts", payoutId: payoutId.toLowerCase() };
}
