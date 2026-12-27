import { supabase } from '@/integrations/supabase/client';
import { getSupabaseUrl, getSupabaseAnonKey } from '@/config/env';
import { Capacitor } from '@capacitor/core';

type Hint = { bookingId: string; bookingRequestId?: string; offerGeneration?: number | string | null; diagnosticOfferGeneration?: number; committedOfferId?: string | null };
type Row = { id: string; booking_id: string; status: string; timeout_at: string; offer_generation: number;
  bookings: { id: string; status: string; worker_id: string | null; booking_type: string; prealert_sent: boolean } };

/** HTTPS response Date, not the push or phone clock, authorizes the remaining lease. */
export function parseDisplaySnapshot(rows: unknown, hint: Hint, serverTime: number, elapsed: number) {
  if (!Array.isArray(rows) || rows.length !== 1 || !Number.isFinite(serverTime) || elapsed < 0) return null;
  const row = rows[0] as Row;
  const b = row?.bookings;
  const generation = hint.diagnosticOfferGeneration ?? (typeof hint.offerGeneration === "number" || /^\d+$/.test(String(hint.offerGeneration ?? "")) ? Number(hint.offerGeneration) : undefined);
  if (hint.committedOfferId && hint.committedOfferId !== hint.bookingRequestId) return null;
  if (!row || row.id !== hint.bookingRequestId || row.booking_id !== hint.bookingId || b?.id !== hint.bookingId
    || !['pending', 'sent', 'queued'].includes(row.status) || b.status !== 'pending' || b.worker_id !== null
    || (b.booking_type === 'scheduled' && b.prealert_sent !== true)
    || !Number.isInteger(row.offer_generation) || row.offer_generation < 1
    || (generation != null && generation !== row.offer_generation)) return null;
  const remaining = Date.parse(row.timeout_at) - serverTime - elapsed - 1000;
  return Number.isFinite(remaining) && remaining > 0 ? { timeoutAt: row.timeout_at, generation: row.offer_generation, remaining } : null;
}

/** One exact JWT/RLS-scoped joined read. Fail closed; existing polling retries valid offers. */
export async function verifyDisplayOffer(hint: Hint) {
  if (!hint.bookingRequestId) return null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      // Android can read HTTPS Date even when browser CORS does not expose it.
      // The native cache reuses this exact snapshot for the subsequent popup.
      const plugin = (window as any).Capacitor?.Plugins?.OverlayPlugin;
      if (!plugin?.verifyBookingOffer) return null;
      const result = await plugin.verifyBookingOffer({ bookingId: hint.bookingId, bookingRequestId: hint.bookingRequestId,
        offerId: hint.committedOfferId ?? '', generation: String(hint.diagnosticOfferGeneration ?? hint.offerGeneration ?? '') });
      const checked = performance.now();
      const { data: { session: current } } = await supabase.auth.getSession();
      if (current?.user.id !== session.user.id || result?.valid !== true || !Number.isFinite(result.expiresAt)
        || !Number.isFinite(result.remainingMillis) || result.remainingMillis <= 0) return null;
      return { timeoutAt: new Date(result.expiresAt * 1000).toISOString(), generation: Number(result.generation),
        remaining: () => Math.max(0, result.remainingMillis - (performance.now() - checked)) };
    }
    const started = performance.now();
    const params = new URLSearchParams({ select: 'id,booking_id,status,timeout_at,offer_generation,bookings!inner(id,status,worker_id,booking_type,prealert_sent)',
      id: `eq.${hint.bookingRequestId}`, booking_id: `eq.${hint.bookingId}`, limit: '2' });
    const response = await fetch(`${getSupabaseUrl()}/rest/v1/booking_requests?${params}`, {
      headers: { apikey: getSupabaseAnonKey(), Authorization: `Bearer ${session.access_token}` },
      signal: AbortSignal.timeout(8000), cache: 'no-store',
    });
    if (!response.ok) return null;
    const rows: unknown = await response.json();
    const checked = performance.now();
    const result = parseDisplaySnapshot(rows, hint, Date.parse(response.headers.get('Date') ?? ''), checked - started);
    const { data: { session: current } } = await supabase.auth.getSession();
    if (!result || current?.user.id !== session.user.id) return null;
    return { timeoutAt: result.timeoutAt, generation: result.generation, remaining: () => Math.max(0, result.remaining - (performance.now() - checked)) };
  } catch { return null; }
}