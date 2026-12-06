// @vitest-environment node
// WM-LIVE-08 source guard: Worker App code must never read the customer's Closing OTP
// or use select("*") on bookings (which breaks once the OTP column is locked).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, test } from "vitest";

const SRC = resolve(__dirname, "../..");
const ALLOWED = new Set(["integrations/supabase/types.ts", "lib/workerBookingColumns.ts", "lib/address.ts", "hooks/useActiveJob.ts"]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return /__tests__|^test$/.test(n) ? [] : files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}
const app = files(SRC).map((p) => ({ rel: p.slice(SRC.length + 1), text: readFileSync(p, "utf8") }));

describe("Closing OTP source guard", () => {
  test("no app file reads completion_otp", () => {
    const hits = app.filter((f) => !ALLOWED.has(f.rel) && f.text.includes("completion_otp")).map((f) => f.rel);
    expect(hits).toEqual([]);
  });
  test("no select('*') on bookings", () => {
    const re = /from\(\s*["']bookings["']\s*\)[\s\S]{0,80}?\.select\(\s*(["']\*["'])?\s*\)/;
    expect(app.filter((f) => re.test(f.text)).map((f) => f.rel)).toEqual([]);
  });
  test("worker completion goes only through the server verification gateways", () => {
    const direct = /from\(\s*["']bookings["']\s*\)[\s\S]{0,200}?\.update\([\s\S]{0,200}?(completion_source|otp_verified_at|status:\s*["']completed["'])/;
    expect(app.filter((f) => direct.test(f.text)).map((f) => f.rel)).toEqual([]);
  });
});
