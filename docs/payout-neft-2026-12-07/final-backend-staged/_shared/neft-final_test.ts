import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildImpsBody, hasSufficientBalance } from "./cashfree-imps.ts";

Deno.test("all new Cashfree requests are NEFT; IMPS/UPI are refused, not silently rerouted", () => {
  const t = { transferId: "didi_test", beneficiaryId: "isolated", amountPaise: 30000, remarks: "Test" };
  assertEquals(buildImpsBody(t).transfer_mode, "neft");
  assertEquals(buildImpsBody({ ...t, mode: "neft" }).transfer_mode, "neft");
  assertThrows(() => buildImpsBody({ ...t, mode: "imps" }), Error, "neft_required");
  assertThrows(() => buildImpsBody({ ...t, mode: "upi" }), Error, "neft_required");
});
Deno.test("wallet arithmetic covers exactly configured expense and in-flight reservations", () => {
  assertEquals(hasSufficientBalance(50708, 20000, 30708), true);
  assertEquals(hasSufficientBalance(50707, 20000, 30708), false);
  for (const values of [[Infinity,0,100], [100,-1,100], [100,0,0], [100,0,NaN], [100.5,0,100]]) assertEquals(hasSufficientBalance(values[0], values[1], values[2]), false);
});