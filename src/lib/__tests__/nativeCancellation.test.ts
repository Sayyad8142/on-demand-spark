import { expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ show: vi.fn(), native: true }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => h.native, getPlatform: () => "android" }, registerPlugin: () => ({ showConfirmedCancellation: h.show }) }));
import { presentNativeCancellation } from "../nativeCancellation";
it("only a positively handled native presentation suppresses the app cancellation screen", async () => {
  h.show.mockResolvedValue({ handled: true }); expect(await presentNativeCancellation("b")).toBe(true);
  h.show.mockResolvedValue({ handled: false }); expect(await presentNativeCancellation("b")).toBe(false);
  h.show.mockRejectedValue(new Error("missing method")); expect(await presentNativeCancellation("b")).toBe(false);
  h.native = false; expect(await presentNativeCancellation("b")).toBe(false);
});