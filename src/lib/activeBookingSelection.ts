import { isActiveWorkStatus } from "./workSafety";
import { DISPATCH_WINDOW_MINUTES } from "./scheduledBookingGuards";

export type SelectionRow = { id: string; worker_id: string | null; status: string; created_at?: string | null; scheduled_date?: string | null; scheduled_time?: string | null };
export const BOOKING_DISPLAY_REFRESH = "bookingDisplayRefresh";
export const isOngoingBooking = (row: SelectionRow) => row.status === "started" || row.status === "in_progress";
const priority = (row: SelectionRow) => isOngoingBooking(row) ? 0 : row.status === "assigned" ? 2 : 1;
export function isFutureActiveAssignment(row: SelectionRow, now = new Date()): boolean {
  if (row.status !== "assigned" || !row.scheduled_date || !row.scheduled_time) return false;
  const time = row.scheduled_time.length === 5 ? `${row.scheduled_time}:00` : row.scheduled_time;
  // Scheduled bookings use business IST, independent of the phone's timezone.
  const at = Date.parse(`${row.scheduled_date}T${time}+05:30`);
  return Number.isFinite(at) && Math.round((at - now.getTime()) / 60_000) > DISPATCH_WINDOW_MINUTES;
}

/** Display only. Preserve the rounded Home window in business IST; never authorize work. */
export function selectActiveBooking<T extends SelectionRow>(rows: readonly T[], workerId: string, now = new Date()): T | null {
  return rows.filter(row => row.worker_id === workerId && isActiveWorkStatus(row.status)
    && !isFutureActiveAssignment(row, now))
    .sort((a, b) => priority(a) - priority(b)
      || (Date.parse(b.created_at ?? "") || 0) - (Date.parse(a.created_at ?? "") || 0)
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] ?? null;
}

export function ongoingBookingIds(rows: readonly SelectionRow[], workerId: string): string[] {
  return [...new Set(rows.filter(row => row.worker_id === workerId && isOngoingBooking(row)).map(row => row.id))].sort();
}