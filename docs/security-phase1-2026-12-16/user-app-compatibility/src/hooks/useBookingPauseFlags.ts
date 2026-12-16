import { istOperatingStatus } from '@/lib/istTime';
import { useQuery } from '@tanstack/react-query';
import { DIRECT_SUPABASE_URL, PRODUCTION_ANON_KEY } from '@/lib/constants';

/** Customer-safe booking pause flags from the public configuration RPC. */
export interface BookingPauseFlags {
  bookingsPaused: boolean;
  scheduledPaused: boolean;
  message: string | null;
}

export const BOOKINGS_PAUSED_FALLBACK_MESSAGE =
  'We are not taking new bookings right now. Please try again later.';
export const SCHEDULED_BOOKINGS_PAUSED_MESSAGE =
  'We are not taking scheduled bookings right now. Please book an instant service or try again later.';

const OPEN: BookingPauseFlags = { bookingsPaused: false, scheduledPaused: false, message: null };

export async function fetchBookingPauseFlags(): Promise<BookingPauseFlags> {
  try {
    const res = await fetch(`${DIRECT_SUPABASE_URL}/rest/v1/rpc/get_public_app_config`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: PRODUCTION_ANON_KEY,
        Authorization: `Bearer ${PRODUCTION_ANON_KEY}`,
        'Cache-Control': 'no-cache',
      },
      body: '{}',
    });
    if (!res.ok) return OPEN;
    const row = await res.json();
    const customMessage = typeof row?.bookings_paused_message === 'string' && row.bookings_paused_message.trim().length > 0
      ? row.bookings_paused_message.trim()
      : null;
    return {
      bookingsPaused: row?.bookings_paused === true,
      scheduledPaused: row?.scheduled_bookings_paused === true,
      message: customMessage,
    };
  } catch {
    return OPEN;
  }
}

export function useBookingPauseFlags(): BookingPauseFlags & { isLoading: boolean } {
  const { data, isLoading } = useQuery({
    queryKey: ['app_config', 'booking_pause_flags'],
    queryFn: fetchBookingPauseFlags,
    staleTime: 30 * 1000,
    gcTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  return { ...(data ?? OPEN), isLoading };
}

export const SERVICE_CLOSED_MESSAGE =
  "We're closed now. Our services are available from 7:00 AM to 7:00 PM. Please schedule for tomorrow.";

export async function checkBookingAllowed(
  bookingType: 'instant' | 'scheduled',
): Promise<{ allowed: boolean; message: string | null }> {
  if (bookingType === 'instant' && !istOperatingStatus().open) {
    return { allowed: false, message: SERVICE_CLOSED_MESSAGE };
  }
  const flags = await fetchBookingPauseFlags();
  if (flags.bookingsPaused) {
    return { allowed: false, message: flags.message || BOOKINGS_PAUSED_FALLBACK_MESSAGE };
  }
  if (bookingType === 'scheduled' && flags.scheduledPaused) {
    return { allowed: false, message: SCHEDULED_BOOKINGS_PAUSED_MESSAGE };
  }
  return { allowed: true, message: null };
}

export function bookingPauseMessageFromError(error: unknown): string | null {
  const msg = typeof error === 'string' ? error : (error as any)?.message || String(error ?? '');
  if (!msg) return null;
  if (msg.includes('SCHEDULED_BOOKINGS_PAUSED')) return SCHEDULED_BOOKINGS_PAUSED_MESSAGE;
  if (msg.includes('BOOKINGS_PAUSED')) return BOOKINGS_PAUSED_FALLBACK_MESSAGE;
  return null;
}
