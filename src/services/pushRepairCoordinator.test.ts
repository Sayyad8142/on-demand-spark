import { describe, expect, it, vi } from "vitest";

const health = vi.hoisted(() => vi.fn());
const repair = vi.hoisted(() => vi.fn());
const from = vi.hoisted(() => vi.fn());
vi.mock("@/lib/pushToken", () => ({
  getPushHealthSnapshot: health,
  performPushRepair: repair,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));

import { getPushRepairStatus, triggerAutomaticPushRepair } from "@/services/pushRepairCoordinator";

describe("push repair account safety", () => {
  it("an account switch invalidates delayed repair completion and status from the old account", async () => {
    let finishOld!: (value: { success: boolean; error: string | null }) => void;
    health.mockImplementation(async (userId: string) => userId === "old"
      ? { permissionGranted: true, tokenExists: false, tokenSyncedToBackend: false, tokenHealthy: false, isHealthy: false }
      : { permissionGranted: true, tokenExists: true, tokenSyncedToBackend: true, tokenHealthy: true, isHealthy: true });
    repair.mockImplementation((userId: string) => userId === "old"
      ? new Promise<{ success: boolean; error: string | null }>((resolve) => { finishOld = resolve; })
      : Promise.resolve({ success: true, error: null }));

    const oldRun = triggerAutomaticPushRepair("old", "test", [0]);
    await vi.waitFor(() => expect(repair).toHaveBeenCalledWith("old", "test-attempt-1", { requestPermission: false }));
    const newRun = triggerAutomaticPushRepair("new", "test", [0]);
    expect(await newRun).toBe(true);
    finishOld({ success: true, error: null });
    expect(await oldRun).toBe(false);
    expect(getPushRepairStatus().userId).toBe("new");
    expect(getPushRepairStatus().phase).toBe("success");
    expect(from).not.toHaveBeenCalled();
  });
});
