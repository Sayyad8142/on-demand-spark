import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAutoHeal } from "../useAutoHeal";

const h = vi.hoisted(() => ({ tables: [] as string[], update: vi.fn(), eq: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  h.tables.push(table);
  return { update: h.update, select: vi.fn(), upsert: vi.fn() };
} } }));

describe("useAutoHeal availability safety", () => {
  beforeEach(() => {
    h.tables.length = 0;
    h.update.mockReset();
    h.eq.mockReset();
    h.update.mockReturnValue({ eq: h.eq });
    h.eq.mockResolvedValue({ error: null });
  });

  it("never reads or creates working hours when the worker has no saved slots", async () => {
    renderHook(() => useAutoHeal("w1", { service_types: ["maid"] }));
    await waitFor(() => expect(h.tables).not.toContain("worker_availability"));
    expect(h.update).not.toHaveBeenCalled();
  });

  it("still repairs only an empty service selection", async () => {
    renderHook(() => useAutoHeal("w1", { service_types: [] }));
    await waitFor(() => expect(h.eq).toHaveBeenCalledWith("id", "w1"));
    expect(h.tables).toEqual(["workers"]);
    expect(h.update).toHaveBeenCalledWith({ service_types: ["maid"] });
  });
});
