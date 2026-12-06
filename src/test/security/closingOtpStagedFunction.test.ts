// @vitest-environment node
// Static isolation checks for the staged legacy completion function. The file
// stays outside supabase/functions and is never deployed by these tests.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

const file = resolve(__dirname, "../../../docs/security-fixes-2026-12-06/closing-otp/edge-function/complete-booking-with-otp.index.ts");
const source = readFileSync(file, "utf8");

describe("staged complete-booking-with-otp safety", () => {
  test("contains no payout creation or historical payout restoration", () => {
    expect(source).not.toContain("createOrFetchPayout");
    expect(source).not.toContain("Missing payout restored");
    expect(source).not.toMatch(/from\("worker_payouts"\)[\s\S]{0,240}?\.insert\(/);
    expect(source).not.toContain("payout_method: \"upi\"");
  });

  test("uses only the shared transactional verifier for completion", () => {
    expect(source).toContain('rpc("_closing_otp_verify_and_complete"');
    expect(source).not.toMatch(/from\("bookings"\)[\s\S]{0,240}?\.update\(/);
    expect(source).not.toContain('from("bookings")\n      .select("*")');
  });

  test("returns lifetime-lock and Start OTP refusals without a legacy fallback", () => {
    expect(source).toContain("OTP_LIFETIME_LOCKED: [423");
    expect(source).toContain("START_NOT_VERIFIED: [409");
    expect(source).toContain("const payout = await getExistingPayout(adminClient, booking_id);");
  });
});
