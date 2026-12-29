import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const h=vi.hoisted(()=>({state:{} as Record<string,unknown>,rpc:vi.fn(),invoke:vi.fn(),uid:"worker-test",stage:"start",left:4,bookingError:null as null | {message:string}}));
vi.mock("@/contexts/AuthContext",()=>({useAuth:()=>({session:{user:{id:h.uid}}})}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{
 rpc:(name:string,args:unknown)=>{h.rpc(name,args);if(name==="verify_start_otp_request")return Promise.resolve({data:{success:false,code:"WRONG_CODE",policy_version:2,attempts_left:h.left,attempts_remaining:h.left},error:null});return {abortSignal:()=>Promise.resolve({data:h.state,error:null})};},
 from:()=>{const q={select:()=>q,eq:()=>q,maybeSingle:()=>Promise.resolve({data:h.bookingError?null:{status:h.stage==="start"?"assigned":"started",start_otp_required:true},error:h.bookingError})};return q;},
 functions:{invoke:(...args:unknown[])=>h.invoke(...args)},auth:{getSession:()=>Promise.resolve({data:{session:{access_token:"synthetic"}}})}
}}));
import StartBooking from "@/pages/StartBooking";
import CompleteBooking from "@/pages/CompleteBooking";
import i18n from "@/i18n/config";
import { setStartupAccount } from "@/lib/startupSession";
import { displayText } from "@/i18n/display";
import { OTP_TEMPORARY_MESSAGE,OTP_MAXIMUM_MESSAGE } from "@/lib/otpAttemptPolicy";
beforeEach(()=>{h.bookingError=null;Object.defineProperty(document,"elementFromPoint",{configurable:true,value:()=>null});vi.stubGlobal("ResizeObserver",class {observe(){} unobserve(){} disconnect(){}});setStartupAccount(h.uid);h.rpc.mockClear();h.invoke.mockClear();sessionStorage.clear();h.state={policy_version:2,code:"OTP_LOCKED",attempts_remaining:0,server_now:"2026-12-17T00:00:00Z",locked_until:"2026-12-17T00:05:00Z",permanent_locked:false};});
afterEach(async()=>{cleanup();
// input-otp schedules selection mirrors at 0/10/50ms without cancelling them on
// unmount. Drain those real callbacks while jsdom still exists, not after teardown.
await act(async()=>{await new Promise(resolve=>setTimeout(resolve,60));});
vi.unstubAllGlobals();await i18n.changeLanguage("en");setStartupAccount(undefined);});
const mount=(stage:string)=>{h.stage=stage;const c=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={c}><MemoryRouter initialEntries={[`/${stage}-booking/b-test`]}><Routes><Route path="/start-booking/:bookingId" element={<StartBooking/>}/><Route path="/end-booking/:bookingId" element={<CompleteBooking/>}/></Routes></MemoryRouter></QueryClientProvider>);return c;};
describe.each(["start","end"])("%s screen",stage=>{
 it('does not choose a legacy flow or submit OTP when the booking guard is unavailable, and recovers on retry',async()=>{
  h.bookingError={message:'network unavailable'};h.state={policy_version:2,code:'READY',attempts_remaining:5};
  const c=mount(stage);
  await screen.findByText('Could not reach Didi Now. Please try again.');
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'1234'}});
  const verify=screen.getByRole('button',{name:stage==='start'?'Verify & Start Booking':'Complete Job'});
  expect(verify).toBeDisabled();expect(h.invoke).not.toHaveBeenCalled();
  expect(h.rpc.mock.calls.every(a=>a[0]==='get_my_otp_attempt_status')).toBe(true);
  h.bookingError=null;fireEvent.click(screen.getByRole('button',{name:/^Try again$/}));
  await waitFor(()=>expect(verify).toBeEnabled());
  expect(h.invoke).not.toHaveBeenCalled();c.clear();
 });
 it.each(["en","hi","te"])("restores backend lock and disables clicks/auto submission in %s",async lang=>{
  await i18n.changeLanguage(lang);const c=mount(stage);
  await waitFor(()=>expect(screen.getByTestId("otp-lockout")).toBeVisible());
  expect(screen.getByRole("alert")).toHaveTextContent(displayText(OTP_TEMPORARY_MESSAGE));
  expect(screen.getByRole("timer")).toHaveTextContent("5:00");
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"1234"}});
  const verify=screen.getByRole("button",{name:stage==="start"?displayText("Verify & Start Booking"):"Complete Job"});
  expect(verify).toBeDisabled();fireEvent.click(verify);expect(h.invoke).not.toHaveBeenCalled();expect(h.rpc.mock.calls.every(a=>a[0]==="get_my_otp_attempt_status")).toBe(true);
  c.clear();
 });
 it("maximum lock gives existing support contact with no verification",async()=>{
  h.state={policy_version:2,code:"OTP_LIFETIME_LOCKED",permanent_locked:true,attempts_remaining:0};const c=mount(stage);
  await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent(OTP_MAXIMUM_MESSAGE));
  expect(screen.getByRole("link",{name:displayText("Contact Support")})).toHaveAttribute("href","tel:8008180018");expect(screen.queryByRole("timer")).not.toBeInTheDocument();c.clear();
 });
 it.each(["en","hi","te"])("renders actual remaining attempts from a wrong verification in %s",async lang=>{
  await i18n.changeLanguage(lang);h.state={policy_version:2,code:"READY",attempts_remaining:5};h.left=1;
  h.invoke.mockResolvedValue({data:null,error:{message:"non-2xx",context:new Response(JSON.stringify({code:"OTP_INCORRECT",policy_version:2,attempts_remaining:1}),{status:400})}});
  const c=mount(stage);await waitFor(()=>expect(h.rpc).toHaveBeenCalled());
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"0000"}});
  await waitFor(()=>expect(screen.getByText(displayText("Incorrect OTP. 1 attempt remaining."))).toBeVisible());
  if(stage==="start")expect(h.rpc.mock.calls.find(a=>a[0]==="verify_start_otp_request")?.[1].p_request_id).toMatch(/^[0-9a-f-]{36}$/);
  else expect(h.invoke.mock.calls[0]?.[1].body.request_id).toMatch(/^[0-9a-f-]{36}$/);
  c.clear();
 });
 it("server READY after reconnection enables manual verification without auto submitting held input",async()=>{
  const c=mount(stage);await waitFor(()=>expect(screen.getByRole("timer")).toBeVisible());
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"1234"}});
  h.state={policy_version:2,code:"READY",attempts_remaining:5,server_now:"2026-12-17T00:06:00Z",locked_until:"2026-12-17T00:05:00Z",permanent_locked:false};
  await act(async()=>{await c.refetchQueries({queryKey:["otp-attempt-status"]});});
  await waitFor(()=>expect(screen.getByRole("button",{name:stage==="start"?"Verify & Start Booking":"Complete Job"})).toBeEnabled());
  expect(h.invoke).not.toHaveBeenCalled();expect(h.rpc.mock.calls.every(a=>a[0]==="get_my_otp_attempt_status")).toBe(true);c.clear();
 });
});
