import { assertEquals } from "jsr:@std/assert@1";
import { classifyFcmError, fcmErrorCode, followupReason, reminderMessage, timingSafeEqual } from "./rules.ts";

Deno.test("token errors classified", () => {
  assertEquals(classifyFcmError("UNREGISTERED"), "permanent_token");
  assertEquals(classifyFcmError("INVALID_ARGUMENT", "bad payload"), "message_invalid");
  assertEquals(classifyFcmError("INVALID_ARGUMENT", "The registration token is not a valid FCM registration token"), "permanent_token");
  assertEquals(classifyFcmError("SENDER_ID_MISMATCH"), "config");
  assertEquals(classifyFcmError("UNAVAILABLE"), "transient");
  assertEquals(followupReason("transient", "UNAVAILABLE"), null);
  assertEquals(followupReason("permanent_token", "UNREGISTERED"), "unregistered_fcm_token");
});
Deno.test("error code read from details", () => {
  assertEquals(fcmErrorCode({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }).code, "UNREGISTERED");
});
Deno.test("data-only message with finite ttl", () => {
  const m = reminderMessage("tok", "w", "r", new Date("2026-12-08T06:30:00Z"));
  assertEquals((m.message as Record<string, unknown>).notification, undefined);
  assertEquals(m.message.data.expires_at, "2026-12-08T09:30:00.000Z");
  assertEquals(m.message.android.ttl, "10800s");
});
Deno.test("maintenance key comparison", () => { assertEquals(timingSafeEqual("a", "a"), true); assertEquals(timingSafeEqual("", ""), false); assertEquals(timingSafeEqual("a", "b"), false); });
