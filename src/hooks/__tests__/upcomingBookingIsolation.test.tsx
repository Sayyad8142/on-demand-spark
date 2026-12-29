import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const h=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc:()=>({abortSignal:()=>h.rpc()})}}));
vi.mock("@/i18n/display",()=>({useWorkerLanguage:()=>{},displayText:(s:string)=>s}));
import { UpcomingBookingsBar } from "@/components/UpcomingBookingsBar";
import { setStartupAccount } from "@/lib/startupSession";
import { BOOKING_DISPLAY_REFRESH } from "@/lib/activeBookingSelection";
const upcoming=(id:string)=>({booking_id:id,community:"Test",service_type:"Maid",scheduled_date:"2099-01-01",scheduled_time:"12:00:00",price_inr:123,status:"assigned"});
beforeEach(()=>{h.rpc.mockReset();setStartupAccount("A");});
describe("upcoming display alongside current work",()=>{
  it('an outage is unavailable rather than no upcoming work and explicit retry recovers',async()=>{
    h.rpc.mockResolvedValue({data:null,error:{message:'connection timeout'}});
    const r=render(<UpcomingBookingsBar userId="A"/>);
    await screen.findByRole('alert');expect(screen.queryByRole('region')).toBeNull();
    h.rpc.mockResolvedValue({data:[upcoming('future')],error:null});
    await act(async()=>{screen.getByRole('button',{name:'Try again'}).click();});
    await screen.findByRole('region',{name:'Upcoming scheduled bookings'});r.unmount();
  });
  it("shows future bookings while excluding the displayed current job",async()=>{
    h.rpc.mockResolvedValue({data:[upcoming("active"),upcoming("future"),{...upcoming("ended"),status:"completed"}],error:null});
    const r=render(<UpcomingBookingsBar userId="A" excludeBookingId="active"/>);
    await screen.findByRole("region",{name:"Upcoming scheduled bookings"});
    expect(screen.getAllByText("123")).toHaveLength(1);r.unmount();
  });
  it("old A response after switching to B never repopulates the visible bar",async()=>{
    let finish!:(v:unknown)=>void;h.rpc.mockReturnValueOnce(new Promise(r=>{finish=r;}));
    const r=render(<UpcomingBookingsBar userId="A"/>);
    await waitFor(()=>expect(h.rpc).toHaveBeenCalledTimes(1));
    setStartupAccount("B");h.rpc.mockResolvedValue({data:[],error:null});r.rerender(<UpcomingBookingsBar userId="B"/>);
    await act(async()=>{finish({data:[upcoming("old")],error:null});});
    await waitFor(()=>expect(h.rpc).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("region")).toBeNull();r.unmount();
  });
  it("shared booking changes refresh without a second realtime subscription",async()=>{
    h.rpc.mockResolvedValueOnce({data:[],error:null});const r=render(<UpcomingBookingsBar userId="A"/>);
    await waitFor(()=>expect(h.rpc).toHaveBeenCalledTimes(1));
    h.rpc.mockResolvedValue({data:[upcoming("new")],error:null});
    await act(async()=>{window.dispatchEvent(new CustomEvent(BOOKING_DISPLAY_REFRESH,{detail:{userId:"A"}}));});
    await screen.findByRole("region",{name:"Upcoming scheduled bookings"});expect(h.rpc).toHaveBeenCalledTimes(2);r.unmount();
  });
});