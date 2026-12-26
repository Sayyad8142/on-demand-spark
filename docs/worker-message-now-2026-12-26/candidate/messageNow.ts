import type { HookEvent, Outcome } from './hook';
const BASE = 'https://cpaas.messagecentral.com';
export interface MessageNowConfig {
  customerId: string;
  password: string;
  senderId: string;
  templateId: string;
  entityId: string;
  /** Exact approved GSM-7 text, including a single {{OTP}} and signing-specific app hash. */
  messageTemplate: string;
}
export type Fetcher = (input: string, init: RequestInit) => Promise<Response>;
function record(v: unknown): Record<string, unknown> | null {
  return !!v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
}
function okCode(v: unknown) { return v === 200 || v === '200'; }
function validateConfig(c: MessageNowConfig) {
  if (![c.customerId, c.password, c.senderId, c.templateId, c.entityId].every(v => typeof v === 'string' && v.trim())) {
    throw new Error('Message Now configuration required');
  }
  const parts = c.messageTemplate.split('{{OTP}}');
  // Conservative one-segment ASCII subset; reject extension chars (which consume extra GSM septets).
  if (parts.length !== 2 || !/^[\x20-\x7e\n\r]+$/.test(c.messageTemplate) || /[\^{}\[\]~|\\]/.test(parts.join('')) ||
      parts.join('').length + 6 > 160) throw new Error('Approved single-segment template required');
}
/** No global fetch fallback: tests must inject a fake; deployment wiring remains intentionally absent. */
export function createMessageNowSender(c: MessageNowConfig, fetcher: Fetcher) {
  validateConfig(c);
  return async (event: HookEvent): Promise<Outcome> => {
    if (!/^\+91[6-9][0-9]{9}$/.test(event.user.phone) || !/^\d{6}$/.test(event.sms.otp)) return 'rejected';
    const message = c.messageTemplate.replace('{{OTP}}', event.sms.otp); // Keep leading zeroes; do NOT generate.
    // Official API puts the encoded password in a query parameter: never log URL/error objects.
    const bytes = new TextEncoder().encode(c.password);
    const key = btoa(String.fromCharCode(...bytes));
    const tokenUrl = new URL(`${BASE}/auth/v1/authentication/token`);
    tokenUrl.search = new URLSearchParams({ customerId: c.customerId, key, scope: 'NEW' }).toString();
    let token: string;
    try {
      const r = await fetcher(tokenUrl.toString(), { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(1200) });
      if (!r.ok) return 'rejected';
      const body = record(await r.json());
      if (!body || !okCode(body.status) || typeof body.token !== 'string' || !body.token) return 'rejected';
      token = body.token;
    } catch { return 'rejected'; } // Token failure precedes any send, no SMS was requested.
    const sendUrl = new URL(`${BASE}/verification/v3/send`);
    sendUrl.search = new URLSearchParams({
      countryCode: '91', mobileNumber: event.user.phone.slice(3), flowType: 'SMS',
      type: 'SMS', messageType: 'OTP', senderId: c.senderId,
      templateId: c.templateId, entityId: c.entityId, message,
    }).toString();
    try {
      const r = await fetcher(sendUrl.toString(), {
        method: 'POST', headers: { authToken: token }, redirect: 'error', signal: AbortSignal.timeout(2000),
      });
      // A failed HTTP status after send can be ambiguous, not evidence of no delivery.
      if (!r.ok) return 'unknown';
      const body = record(await r.json()); const data = record(body?.data);
      if (!body || !data) return 'unknown';
      if (!okCode(body.responseCode) || !okCode(data.responseCode)) return 'rejected';
      if (data.errorMessage != null && data.errorMessage !== '') return 'rejected';
      if (typeof data.transactionId !== 'string' || !data.transactionId.trim()) return 'unknown';
      return 'accepted'; // API accepted, not proof of handset delivery or completed authentication.
    } catch { return 'unknown'; } // Never retry, resend or fall back after an uncertain send.
  };
}
