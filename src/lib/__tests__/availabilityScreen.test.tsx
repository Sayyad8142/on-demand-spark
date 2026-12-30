import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

type SavedRow = { day_of_week: number; slots: string[] };
const upserts: { table: string; rows: SavedRow[]; opts: unknown }[] = [];
const guideInit = vi.hoisted(() => vi.fn(() => ({ state: "idle", toggle: vi.fn() })));

let multipleCommunities = false;
let services = ["maid", "bathroom_cleaning"];
let metadata = true;
let savedSlots = ["07:00:00", "07:30:00"];
let unavailable = false;
let missingWorker = false;
const ensure = vi.fn(async (..._args: unknown[]) => ({ error: null }));
vi.mock("@/hooks/useServicePricing", () => ({ useServicePricing: () => ({ error: false, data: { communities: [{
  id: "test", name: "Test Community", commission: { percent: 0 }, live: { slotsApplyTo: "scheduled", ...(metadata ? { slotsByService: { schema_version: "service-slot-applicability-v1", maid: "instant_and_scheduled", bathroom_cleaning: "scheduled" } } : {}) },
  slots: multipleCommunities ? [{ service_key: "bathroom_cleaning", slot_time: "07:00:00", adjustment_inr: -5 }] : [{ service_key: "maid", slot_time: "07:00:00", adjustment_inr: 10 },
    { service_key: "bathroom_cleaning", slot_time: "07:00:00", adjustment_inr: -5 },
    { service_key: "maid", slot_time: "07:30:00", adjustment_inr: 1000000 }]
}, ...(multipleCommunities ? [{ id: "second", name: "Second Community", commission: { percent: 0 }, live: { slotsApplyTo: "scheduled", ...(metadata ? { slotsByService: { schema_version: "service-slot-applicability-v1", maid: "instant_and_scheduled", bathroom_cleaning: "scheduled" } } : {}) }, slots: [{service_key: "maid", slot_time: "07:00:00", adjustment_inr: 20}] }] : [])] } }) }));
const authValue = { user: { id: "w1" } };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => authValue }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/BottomNav", () => ({ default: () => null }));
vi.mock("@/integrations/supabase/client", () => {
  const chain = (table: string) => {
    const q = {
      select: () => q, eq: () => q,
      maybeSingle: async () => ({ data: missingWorker ? null : { id: "w1", service_types: services }, error: null }),
      order: async () => ({ data: unavailable ? null : [{ day_of_week: 0, slots: savedSlots }], error: unavailable ? { message: 'connection timeout' } : null }),
      upsert: async (rows: unknown, opts: unknown) => { upserts.push({ table, rows: rows as SavedRow[], opts }); return { error: null }; },
    };
    return q;
  };
  return { supabase: { from: chain, rpc: (...args: unknown[]) => ensure(...args) } };
});
vi.mock("@/hooks/useAvailabilityGuide", () => ({ useAvailabilityGuide: guideInit }));

vi.mock('@/lib/ownWorker', () => ({ ownWorkerId: async () => missingWorker ? null : 'w1' }));
import i18n from "@/i18n/config";
import Availability from "@/pages/Availability";

function renderScreen(path = "/availability") {
  return render(<MemoryRouter initialEntries={[path]}><Availability /></MemoryRouter>);
}

describe("Availability screen: working hours and surge information", () => {
  beforeEach(async () => {
    multipleCommunities = false; metadata = true;
    services = ["maid", "bathroom_cleaning"]; savedSlots = ["07:00:00", "07:30:00"];
    upserts.length = 0; guideInit.mockClear();
    unavailable = false; missingWorker = false; ensure.mockClear();
    await i18n.changeLanguage("en");
  });
  it('an availability read outage never permits replacing saved hours with an empty selection',async()=>{
    unavailable=true;renderScreen();
    await screen.findByText('Failed to load your availability');
    expect(screen.getByRole('button',{name:'Save My Working Time'})).toBeDisabled();
    expect(upserts).toHaveLength(0);
    unavailable=false;fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Save My Working Time'})).toBeEnabled());
    fireEvent.click(screen.getByText('MON'));
    expect(screen.getByRole('switch',{name:/7:00 AM\s*– 7:30 AM/})).toHaveAttribute('aria-checked','true');
  });
  it('missing identity never invokes an automatic worker creation or relinking operation',async()=>{
    missingWorker=true;renderScreen();
    await screen.findByText('Failed to load your availability');
    expect(ensure).not.toHaveBeenCalled();expect(upserts).toHaveLength(0);
    expect(screen.getByRole('button',{name:'Save My Working Time'})).toBeDisabled();
  });

  it("shows the new labels and saves exactly the same data as before", async () => {
    renderScreen();
    await screen.findByText("When Can You Work?");
    fireEvent.click(screen.getByText("MON"));
    fireEvent.click(screen.getByText("Full Day"));
    fireEvent.click(screen.getByText("Remove All"));
    fireEvent.click(screen.getByText("7:00 AM"));
    fireEvent.click(screen.getByText("Same for Every Day"));
    fireEvent.click(screen.getByText("Save My Working Time"));
    await waitFor(() => expect(upserts).toHaveLength(1));
    const { table, rows, opts } = upserts[0];
    expect(table).toBe("worker_availability");
    expect(opts).toEqual({ onConflict: "worker_id,day_of_week", ignoreDuplicates: false });
    expect(rows).toHaveLength(7);
    for (let d = 0; d < 7; d++) expect(rows[d]).toEqual({ worker_id: "w1", day_of_week: d, slots: ["07:00:00"] });
  });

  it("with Same for Every Day on, later slot changes apply to every day", async () => {
    renderScreen();
    await screen.findByText("When Can You Work?");
    fireEvent.click(screen.getByText("MON"));
    fireEvent.click(screen.getByText("Same for Every Day"));
    fireEvent.click(screen.getByText("8:00 AM"));
    fireEvent.click(screen.getByText("Save My Working Time"));
    await waitFor(() => expect(upserts).toHaveLength(1));
    const { rows } = upserts[0];
    for (let d = 0; d < 7; d++) expect(rows[d].slots).toEqual(["07:00:00", "07:30:00", "08:00:00"]);
  });

  it.each([["maid"], ["bathroom_cleaning"], ["maid", "bathroom_cleaning"]])("shows only qualified service hints without changing shared hours: %s", async (...eligible) => {
    services = eligible;
    renderScreen();
    await screen.findByText("When Can You Work?");
    expect(screen.queryByText("Select Service")).not.toBeInTheDocument();
    expect(screen.queryByText("Maid Service: Instant and scheduled bookings.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "About estimated earnings" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeVisible();
    const maidApplicability = within(dialog).queryByText("Maid Service:");
    const bathroomApplicability = within(dialog).queryByText("Bathroom Cleaning:");
    expect(!!maidApplicability).toBe(eligible.includes("maid"));
    expect(!!bathroomApplicability).toBe(eligible.includes("bathroom_cleaning"));
    if (maidApplicability) expect(maidApplicability.parentElement).toHaveTextContent("Maid Service: Instant and scheduled bookings.");
    if (bathroomApplicability) expect(bathroomApplicability.parentElement).toHaveTextContent("Bathroom Cleaning: Scheduled bookings only.");
    expect(screen.getByText("Green amounts indicate extra earnings.")).toBeVisible();
    expect(screen.getByText("Orange amounts indicate reduced earnings.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const first = screen.getByRole("switch", { name: /7:00 AM\s*– 7:30 AM/ });
    expect(first.textContent?.includes("Maid +₹10")).toBe(eligible.includes("maid"));
    expect(first.textContent?.includes("Bathroom −₹5")).toBe(eligible.includes("bathroom_cleaning"));
    expect(first).not.toHaveTextContent("estimated extra earnings");
    expect(first).not.toHaveTextContent("estimated reduced earnings");
    if (eligible.length === 2) {
      const maidTag = screen.getByText("Maid +₹10");
      const bathroomTag = screen.getByText("Bathroom −₹5");
      expect(maidTag.parentElement?.parentElement).toBe(bathroomTag.parentElement?.parentElement);
      expect(maidTag.parentElement?.parentElement).toHaveClass("flex", "flex-wrap");
    }
    fireEvent.click(screen.getByText("MON"));
    expect(first).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByText("Save My Working Time"));
    await waitFor(() => expect(upserts).toHaveLength(1));
    expect(upserts[0].rows[0].slots).toEqual(savedSlots);
  });

  it("keeps old catalogue replies conservatively scheduled-only", async () => {
    metadata = false;
    renderScreen(); await screen.findByText("When Can You Work?");
    fireEvent.click(screen.getByRole("button", { name: "About estimated earnings" }));
    expect(screen.getByText("Maid Service:").parentElement).toHaveTextContent("Maid Service: Scheduled bookings only.");
    expect(screen.queryByText(/Instant and scheduled bookings/)).not.toBeInTheDocument();
  });

  it("keeps community selection available even when the selected community has no qualified hints", async () => {
    multipleCommunities = true; services = ["maid"];
    renderScreen(); await screen.findByText("When Can You Work?");
    expect(screen.queryByText(/estimated extra earnings/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Second Community" }));
    expect(screen.getByRole("switch", { name: /7:00 AM\s*– 7:30 AM/ })).toHaveTextContent("+₹20");
    fireEvent.click(screen.getByRole("button", { name: "Test Community" }));
    expect(screen.getByRole("button", { name: "Second Community" })).toBeInTheDocument();
  });

  it("keeps unsaved day edits and reads starts without seconds; last slot ends at 7 PM", async () => {
    savedSlots = ["07:00"];
    renderScreen();
    await screen.findByText("When Can You Work?");
    fireEvent.click(screen.getByText("MON"));
    expect(screen.getByRole("switch", { name: /7:00 AM\s*– 7:30 AM/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByText("8:00 AM"));
    fireEvent.click(screen.getByText("TUE"));
    fireEvent.click(screen.getByText("MON"));
    expect(screen.getByRole("switch", { name: /8:00 AM\s*– 8:30 AM/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: /6:30 PM\s*– 7:00 PM/ })).toBeInTheDocument();
  });

  it.each(["en", "hi", "te"])("does not initialize or play audio in %s, including signup setup", async language => {
    await i18n.changeLanguage(language);
    for (const path of ["/availability", "/availability?from=signup"]) {
      const view = renderScreen(path);
      await screen.findByRole("heading", { name: String(i18n.t("availability.title")) });
      expect(screen.queryByRole("button", { name: String(i18n.t("availability.voiceListen")) })).not.toBeInTheDocument();
      expect(guideInit).not.toHaveBeenCalled();
      view.unmount();
    }
  });
});
