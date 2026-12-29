import { afterEach, expect, it, vi } from "vitest";
import { parsePayoutSuccess, payoutTapPath } from "../payoutSuccessNotification";
import { payoutEventText, payoutEventDedupeKey, payoutEventForWorker } from "../payoutEvents";

// Synthetic values using Admin migration 20261214123642's exact data contract; no payment or network.
const worker = "11111111-2222-4333-8444-555555555555";
const payout = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const payload = {
  type: "PAYOUT_SUCCESS", notification_type: "PAYOUT_SUCCESS", worker_id: worker, payout_id: payout,
  amount: "350.50", amount_inr: "350.50", currency: "INR", payout_type: "instant", attempt_no: "1",
  paid_at: "14 Dec, 6:12 PM", paid_at_utc: "2026-12-14T12:42:00Z",
  screen: "payout_history", route: "/earnings/payouts", click_action: "OPEN_PAYOUT_HISTORY",
  title: "Payment received", body: "₹350.50 received. Paid on 14 Dec, 6:12 PM IST.",
  title_hi: "भुगतान प्राप्त हुआ", body_hi: "₹350.50 प्राप्त हुए। भुगतान समय: 14 Dec, 6:12 PM IST।",
  title_te: "చెల్లింపు అందింది", body_te: "₹350.50 జమ అయింది. చెల్లింపు సమయం: 14 Dec, 6:12 PM IST.",
  show_overlay: "false",
};
const state = vi.hoisted(() => ({
  listeners: new Map<string, (data: unknown) => Promise<void>>(),
  own: vi.fn(), session: vi.fn(), process: vi.fn(), ack: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/push-notifications", () => ({ PushNotifications: {
  addListener: vi.fn((name, callback) => { state.listeners.set(name, callback); }),
} }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: state.session }, rpc: state.own } }));
vi.mock("@/services/bookingAlertCoordinator", () => ({ processIncomingBooking: state.process }));
vi.mock("@/lib/bookingAck", () => ({ extractAckToken: vi.fn(), rememberAckToken: vi.fn(), ackBookingDelivery: state.ack }));

afterEach(() => { vi.clearAllMocks(); vi.resetModules(); state.listeners.clear(); });

it("accepts Admin's amount/date/time/history fields without changing localized server text or dedupe", () => {
  expect(parsePayoutSuccess(payload)).toEqual({ payoutId: payout, amount: "350.50", daily: false });
  expect(payoutEventText(payload, "en")?.body).toBe(payload.body);
  expect(payoutEventText(payload, "hi")?.body).toBe(payload.body_hi);
  expect(payoutEventText(payload, "te")?.body).toBe(payload.body_te);
  expect(payoutTapPath(payout)).toBe(`${payload.route}?payout=${payout}`);
  expect(payoutEventDedupeKey(payload)).toBe(`success|${payout}`);
  expect(payoutEventForWorker(payload, worker)).toBe(true);
  expect(payoutEventForWorker(payload, payout)).toBe(false);
});

it("simulated receive refreshes only; a verified tap opens fixed history, never the supplied URL", async () => {
  state.session.mockResolvedValue({ data: { session: { user: { id: "synthetic-login" } } } });
  state.own.mockResolvedValue({ data: worker, error: null });
  const navigate = vi.fn();
  window.addEventListener("native:navigate", navigate);
  try {
    const { initFCM } = await import("../fcm");
    await initFCM();
    await state.listeners.get("pushNotificationReceived")?.({ data: payload });
    expect(navigate).not.toHaveBeenCalled();
    await state.listeners.get("pushNotificationActionPerformed")?.({ notification: { data: { ...payload, route: "https://invalid.example" } } });
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0].detail).toEqual({ screen: "payouts", payoutId: payout });
    expect(state.process).not.toHaveBeenCalled();
    expect(state.ack).not.toHaveBeenCalled();
  } finally { window.removeEventListener("native:navigate", navigate); }
});

it("another worker's simulated tap cannot navigate or enter booking handling", async () => {
  state.session.mockResolvedValue({ data: { session: { user: { id: "synthetic-login" } } } });
  state.own.mockResolvedValue({ data: payout, error: null });
  const navigate = vi.fn();
  window.addEventListener("native:navigate", navigate);
  try {
    const { initFCM } = await import("../fcm");
    await initFCM();
    await state.listeners.get("pushNotificationActionPerformed")?.({ notification: { data: payload } });
    expect(navigate).not.toHaveBeenCalled();
    expect(state.process).not.toHaveBeenCalled();
  } finally { window.removeEventListener("native:navigate", navigate); }
});

it('a payout lookup completing after logout cannot refresh or navigate the next account', async () => {
  state.session.mockResolvedValue({ data: { session: { user: { id: 'first' } } } });
  let resolve!: (v: { data: string; error: null }) => void;
  state.own.mockImplementation(() => new Promise(r => { resolve = r; }));
  const { initFCM, stopFCM } = await import('../fcm');
  await initFCM('first');
  const navigate = vi.fn();
  window.addEventListener('native:navigate', navigate);
  try {
    const pending = state.listeners.get('pushNotificationActionPerformed')?.({ notification: { data: payload } });
    await Promise.resolve();
    stopFCM();
    await initFCM('second');
    resolve({ data: worker, error: null });
    await pending;
    expect(navigate).not.toHaveBeenCalled();
  } finally { window.removeEventListener('native:navigate', navigate); }
});