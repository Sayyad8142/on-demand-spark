import { describe, expect, it } from "vitest";
import { parseOtpAttemptState, otpCountdown } from "../otpAttemptPolicy";
const locked={policy_version:2,code:"OTP_LOCKED",attempts_remaining:0,server_now:"2026-12-17T00:00:00Z",locked_until:"2026-12-17T00:05:00Z",permanent_locked:false};
describe("OTP server snapshot display",()=>{
 it("counts down from server time, not phone clock, and does not locally unlock",()=>{
  const s=parseOtpAttemptState(locked);expect(otpCountdown(s,0)).toBe(300);expect(otpCountdown(s,120_000)).toBe(180);expect(otpCountdown(s,300_000)).toBe(0);expect(s?.locked).toBe(true);
 });
 it("reopen uses remaining server duration",()=>{expect(otpCountdown(parseOtpAttemptState({...locked,server_now:"2026-12-17T00:02:00Z"}),0)).toBe(180);});
 it("permanent and legacy unknown locks never invent a countdown",()=>{
  expect(parseOtpAttemptState({code:"LOCKED"})?.permanent).toBe(true);expect(otpCountdown(parseOtpAttemptState({...locked,permanent_locked:true}),500_000)).toBe(0);
 });
 it("legacy End temporary duration remains server-owned and is not a permanent Start lock",()=>{
  const s=parseOtpAttemptState({code:"OTP_LOCKED",retry_after_seconds:900});expect(s?.permanent).toBe(false);expect(otpCountdown(s,0)).toBe(900);
 });
 it("only server READY after expiry unlocks and rejects invented remaining numbers",()=>{
  expect(parseOtpAttemptState({...locked,code:"READY",server_now:"2026-12-17T00:06:00Z"})?.locked).toBe(false);
  expect(parseOtpAttemptState({...locked,attempts_remaining:200})?.remaining).toBeNull();
 });
});
