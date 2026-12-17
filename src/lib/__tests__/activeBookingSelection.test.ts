import { describe, expect, it } from "vitest";
import { ongoingBookingIds, selectActiveBooking } from "../activeBookingSelection";
import { mergeActiveBooking } from "../activeBookingCache";
const now = new Date("2026-12-17T12:00:00+05:30");
const row = (id: string, status = "assigned", overrides = {}) => ({ id, status, worker_id: "own", created_at: "2026-12-17T08:00:00Z", ...overrides });
const future = row("future", "assigned", { scheduled_date: "2026-12-18", scheduled_time: "12:00:00" });
describe("display priority, never booking authority", () => {
  it("one ongoing booking remains selected", () => expect(selectActiveBooking([row("ongoing", "started")], "own", now)?.id).toBe("ongoing"));
  it("ongoing beats future and newly assigned work regardless of creation time", () => {
    expect(selectActiveBooking([future, row("new", "assigned", {created_at:"2026-12-17T09:00:00Z"}), row("old", "in_progress")], "own", now)?.id).toBe("old");
  });
  it("multiple future schedules are not active", () => expect(selectActiveBooking([future, {...future,id:"future2"}], "own", now)).toBeNull());
  it("keeps the existing rounded window, including its exact boundary", () => {
    const scheduled=row("eligible","assigned",{scheduled_date:"2026-12-17",scheduled_time:"12:10:29"});
    expect(selectActiveBooking([scheduled],"own",now)?.id).toBe("eligible");
    expect(selectActiveBooking([{...scheduled,scheduled_time:"12:10:30"}],"own",now)).toBeNull();
  });
  it("malformed or absent scheduling preserves the existing visible behavior", () => expect(selectActiveBooking([row("bad","assigned",{scheduled_date:"bad",scheduled_time:"bad"})],"own",now)?.id).toBe("bad"));
  it("multiple unexpected ongoing rows remain discoverable with deterministic IDs", () => {
    const rows=[row("b","in_progress"),row("a","started"),row("x","started",{worker_id:"other"})];
    expect(selectActiveBooking(rows,"own",now)?.id).toBe("a");
    expect(selectActiveBooking([...rows].reverse(),"own",now)?.id).toBe("a");
    expect(ongoingBookingIds(rows,"own")).toEqual(["a","b"]);
  });
  it("same-status ordering uses newest creation, then stable ID", () => {
    expect(selectActiveBooking([row("a"),row("b","assigned",{created_at:"2026-12-17T09:00:00Z"})],"own",now)?.id).toBe("b");
    expect(selectActiveBooking([row("b"),row("a")],"own",now)?.id).toBe("a");
  });
  it("completed/cancelled work yields the next eligible booking and never another worker", () => {
    for (const status of ["completed","cancelled"]) expect(selectActiveBooking([row("old",status),row("next"),row("other","started",{worker_id:"other"})],"own",now)?.id).toBe("next");
  });
  it("a different realtime assignment cannot displace ongoing work", () => {
    const ongoing=row("ongoing","started");
    expect(mergeActiveBooking(ongoing,row("assigned"),"own")).toEqual(ongoing);
    expect(mergeActiveBooking(row("assigned"),ongoing,"own")).toEqual(ongoing);
  });
  it("stale same-booking events cannot replace newer server state", () => {
    const current={...row("same","started"),updated_at:"2026-12-17T09:00:00Z"};
    expect(mergeActiveBooking(current,{...current,status:"assigned",updated_at:"2026-12-17T08:00:00Z"},"own")).toEqual(current);
  });
});