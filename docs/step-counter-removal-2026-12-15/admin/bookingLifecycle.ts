/** Display only: never infer worker inactivity or arrival from absent telemetry. */
export interface LifecycleBooking {
  status: string;
  worker_id?: string | null;
  start_otp_required?: boolean | null;
  accepted_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
}
const validTime = (value?: string | null) => !!value && Number.isFinite(Date.parse(value));
export function bookingLifecycleLabel(b: LifecycleBooking): string {
  if (b.status === "completed") return "Completed";
  if (b.status === "cancelled") return "Cancelled";
  if (b.status === "started") {
    return validTime(b.started_at) ? "Service started · Awaiting End OTP" : "Started · Timestamp unavailable";
  }
  const assigned = ["assigned", "accepted", "on_the_way"].includes(b.status);
  if (assigned && b.start_otp_required === true) return "Awaiting Start OTP";
  if (assigned && (b.status !== "assigned" || validTime(b.accepted_at))) return "Accepted";
  if (b.status === "assigned") return "Assigned";
  return "Booking status: " + b.status.replace(/_/g, " ");
}
