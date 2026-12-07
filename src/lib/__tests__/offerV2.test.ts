import { describe, it, expect } from "vitest";
import { offerV2Identity, tapIsOlderGeneration, v2ClosedError } from "@/lib/offerV2";
const id = "11111111-2222-3333-4444-555555555555";
describe("offer-v2 contract", () => {
  it("uses v2 only with a request uuid and integer generation", () => {
    expect(offerV2Identity({ id, offer_generation: 2 })).toEqual({ requestId: id, generation: 2 });
    expect(offerV2Identity({ id, offer_generation: null })).toBeNull();
    expect(offerV2Identity({ id: "x", offer_generation: 1 })).toBeNull();
    expect(offerV2Identity({ id, offer_generation: 0 })).toBeNull();
  });
  it("a later server deadline means the tap is an older generation", () => {
    expect(tapIsOlderGeneration("2026-12-07T10:00:00Z", "2026-12-07T10:01:00Z")).toBe(true);
    expect(tapIsOlderGeneration("2026-12-07T10:00:00Z", "2026-12-07T10:00:00.500Z")).toBe(false);
    expect(tapIsOlderGeneration(undefined, "2026-12-07T10:01:00Z")).toBe(false);
  });
  it("maps stale refusals to closed offers", () => {
    expect(v2ClosedError("stale-offer-generation")).toBe("offer-closed");
    expect(v2ClosedError("offer-expired")).toBe("offer-expired");
    expect(v2ClosedError("network")).toBeNull();
  });
});
