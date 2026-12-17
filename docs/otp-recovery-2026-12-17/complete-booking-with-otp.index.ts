import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "https://paywwbuqycovjopryele.supabase.co";
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const COMPLETABLE_STATUSES = ["assigned", "accepted", "on_the_way", "started"];

type BookingRow = {
  id: string;
  worker_id: string | null;
  status: string;
  payment_method: string | null;
  payment_status: string | null;
  worker_collected_payment: boolean | null;
};

type WorkerPayoutRow = {
  booking_id: string;
  worker_id: string;
  gross_amount: number;
  platform_fee: number;
  payout_amount: number;
  status: string;
  paid_at?: string | null;
  reference_id?: string | null;
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const formatPayout = (payout: WorkerPayoutRow | null) =>
  payout
    ? {
        payout_amount: payout.payout_amount,
        platform_fee: payout.platform_fee,
        gross_amount: payout.gross_amount,
        status: payout.status,
        paid_at: payout.paid_at ?? null,
        reference_id: payout.reference_id ?? null,
      }
    : null;

const normalizeOtp = (value: unknown) => String(value ?? "").replace(/\D/g, "").trim();

// Read-only display data. This function never creates, repairs or restores a payout.
async function getExistingPayout(adminClient: any, bookingId: string) {
  const { data, error } = await adminClient
    .from("worker_payouts")
    .select("booking_id, worker_id, gross_amount, platform_fee, payout_amount, status, paid_at, reference_id")
    .eq("booking_id", bookingId)
    .maybeSingle();

  if (error) {
    console.error("Failed to fetch existing payout:", error);
    throw error;
  }
  return data as WorkerPayoutRow | null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Missing authorization" }, 401);

    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return jsonResponse({ error: "Unauthorized" }, 401);

    const { booking_id, otp, request_id } = await req.json();
    if (request_id !== undefined && (typeof request_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request_id))) {
      return jsonResponse({ error: "Invalid request identifier", code: "INVALID_REQUEST" }, 400);
    }
    const enteredOtp = normalizeOtp(otp);
    console.log("[OTP_DEBUG] request_received", {
      booking_id,
      raw_type: typeof otp,
      raw_length: String(otp ?? "").length,
      cleaned_length: enteredOtp.length,
    });
    if (!booking_id || !enteredOtp) {
      return jsonResponse({ error: "booking_id and otp are required" }, 400);
    }

    const { data: worker } = await adminClient
      .from("workers")
      .select("id")
      .eq("user_id", user.id) // login maps to a worker only via workers.user_id (never workers.id)
      .limit(1)
      .maybeSingle();
    if (!worker) return jsonResponse({ error: "Worker not found" }, 404);

    // The service role may read these fields; no OTP or full-row select is needed.
    const { data: booking, error: bookingError } = await adminClient
      .from("bookings")
      .select("id, worker_id, status, payment_method, payment_status, worker_collected_payment")
      .eq("id", booking_id)
      .single();
    if (bookingError || !booking) return jsonResponse({ error: "Booking not found" }, 404);

    const bookingRow = booking as BookingRow;
    if (bookingRow.worker_id !== worker.id) {
      return jsonResponse({ error: "This booking is not assigned to you" }, 403);
    }

    // Idempotent replay is read-only: a missing historical payout stays missing.
    if (bookingRow.status === "completed") {
      const payout = await getExistingPayout(adminClient, booking_id);
      return jsonResponse({
        success: true,
        already_completed: true,
        payout_already_exists: payout !== null,
        message: "Booking already completed.",
        payout: formatPayout(payout),
      });
    }

    if (!COMPLETABLE_STATUSES.includes(bookingRow.status)) {
      return jsonResponse({ error: `Cannot complete booking in status: ${bookingRow.status}` }, 400);
    }

    // One authoritative transaction verifies the code, enforces temporary and
    // lifetime limits, checks Start OTP when required, and completes the booking.
    if (enteredOtp.length !== 4) {
      return jsonResponse({ error: "Invalid OTP. Please check with the customer.", code: "OTP_INCORRECT" }, 400);
    }
    const { data: verdict, error: verifyError } = await adminClient.rpc(request_id ? "_closing_otp_verify_and_complete_request" : "_closing_otp_verify_and_complete", {
      p_booking_id: booking_id,
      p_worker_id: worker.id,
      p_otp: enteredOtp,
      ...(request_id ? { p_request_id: request_id } : {}),
    });
    if (verifyError || !verdict || typeof verdict !== "object") {
      console.error("[CLOSING_OTP] verification unavailable", { booking_id, code: verifyError?.code ?? null });
      return jsonResponse({ error: "Could not verify OTP. Please try again.", code: "VERIFY_UNAVAILABLE" }, 503);
    }
    const v = verdict as {
      ok: boolean;
      code?: string;
      completed?: boolean;
      already_completed?: boolean;
      attempts_remaining?: number;
      retry_after_seconds?: number;
      policy_version?: number; server_now?: string; locked_until?: string; permanent_locked?: boolean;
    };
    console.log("[CLOSING_OTP] verdict", { booking_id, ok: v.ok, code: v.code ?? null });
    if (!v.ok) {
      const map: Record<string, [number, string]> = {
        OTP_INCORRECT: [400, "Invalid OTP. Please check with the customer."],
        OTP_LOCKED: [429, "Too many wrong OTP attempts. Please try again later."],
        OTP_LIFETIME_LOCKED: [423, "This OTP is locked. Please contact support."],
        OTP_TOO_FAST: [429, "Please wait a few seconds before trying again."],
        START_NOT_VERIFIED: [409, "Start OTP has not been verified yet. Start the booking first."],
        NOT_ASSIGNED: [403, "This booking is not assigned to you"],
        BOOKING_NOT_COMPLETABLE: [409, "This booking can no longer be completed."],
        OTP_NOT_GENERATED: [400, "No completion OTP has been generated for this booking."],
        BOOKING_NOT_FOUND: [404, "Booking not found"],
      };
      const [httpStatus, message] = map[v.code ?? ""] ?? [400, "Could not verify OTP."];
      return jsonResponse({
        error: message,
        code: v.code ?? "UNKNOWN",
        attempts_remaining: v.attempts_remaining ?? null,
        retry_after_seconds: v.retry_after_seconds ?? null,
        policy_version: v.policy_version ?? null,
        server_now: v.server_now ?? null,
        locked_until: v.locked_until ?? null,
        permanent_locked: v.permanent_locked ?? false,
      }, httpStatus);
    }

    if (v.already_completed || !v.completed) {
      const payout = await getExistingPayout(adminClient, booking_id);
      return jsonResponse({
        success: true,
        already_completed: true,
        payout_already_exists: payout !== null,
        message: "Booking already completed.",
        payout: formatPayout(payout),
      });
    }

    const now = new Date().toISOString();
    console.log("[BOOKING_STATUS_AFTER]", { booking_id, status: "completed" });
    await adminClient.from("booking_status_history").insert({
      booking_id,
      from_status: bookingRow.status,
      to_status: "completed",
      changed_by: worker.id,
      note: "Completed via OTP verification by worker",
    });
    await adminClient.from("booking_events").insert({
      booking_id,
      type: "completed",
      meta: {
        completed_by: "worker",
        completion_source: "otp",
        otp_verified_at: now,
        worker_id: worker.id,
        from_status: bookingRow.status,
      },
    });

    // The existing database/payout engine alone decides whether earnings exist.
    const payout = await getExistingPayout(adminClient, booking_id);
    return jsonResponse({
      success: true,
      payout_already_exists: payout !== null,
      message: "Booking completed successfully",
      payout: formatPayout(payout),
    });
  } catch (err) {
    console.error("Unexpected error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
