import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rpc: vi.fn(), request: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc } }));

import { checkSignInEligibility, parseSignInEligibility, parseVerifiedSignInEligibility, revalidateSignInEligibility } from "@/lib/loginEligibility";

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  h.rpc.mockImplementation(() => ({ abortSignal: h.request }));
  h.request.mockResolvedValue({ data: { contract_version: 1, status: "eligible" }, error: null });
});

describe("login eligibility adapter", () => {
  it("normalizes +91 input and calls only the minimal precheck contract", async () => {
    await expect(checkSignInEligibility("9876543210")).resolves.toBe("eligible");
    expect(h.rpc).toHaveBeenCalledWith("check_worker_login_eligibility", { p_phone: "+919876543210" });
    expect(h.request).toHaveBeenCalledOnce();
  });

  it("uses a parameterless own-session recheck", async () => {
    h.request.mockResolvedValue({ data: { contract_version: 1, status: "recovery_required" }, error: null });
    await expect(revalidateSignInEligibility()).resolves.toBe("recovery_required");
    expect(h.rpc).toHaveBeenCalledWith("get_my_login_eligibility", undefined);
  });

  it("fails closed on malformed or unexpected server answers", () => {
    for (const value of [null, true, {}, { contract_version: 1, status: "yes" }, { contract_version: 2, status: "eligible" }]) {
      expect(() => parseSignInEligibility(value)).toThrow();
    }
    expect(parseVerifiedSignInEligibility({ contract_version: 1, status: "restricted" })).toBe("restricted");
  });

  it("makes no request while offline and propagates server failures", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    await expect(checkSignInEligibility("9876543210")).rejects.toThrow("offline");
    expect(h.rpc).not.toHaveBeenCalled();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    h.request.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing" } });
    await expect(checkSignInEligibility("9876543210")).rejects.toMatchObject({ code: "PGRST202" });
  });

  it("bounds a stalled eligibility request without issuing another request", async () => {
    vi.useFakeTimers();
    h.request.mockReturnValue(new Promise(() => {}));
    const result = checkSignInEligibility("9876543210");
    const assertion = expect(result).rejects.toThrow("Read timed out");
    await vi.advanceTimersByTimeAsync(6_000);
    await assertion;
    expect(h.rpc).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
