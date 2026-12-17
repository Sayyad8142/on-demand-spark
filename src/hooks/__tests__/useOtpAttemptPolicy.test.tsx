import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
const h=vi.hoisted(()=>({uid:"a",read:vi.fn()}));
vi.mock("@/contexts/AuthContext",()=>({useAuth:()=>({session:{user:{id:h.uid}}})}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc:(...args:unknown[])=>({abortSignal:()=>h.read(...args)})}}));
import { useOtpAttemptPolicy } from "../useOtpAttemptPolicy";
import { setStartupAccount, invalidateStartupAccount } from "@/lib/startupSession";
const ready={policy_version:2,code:"READY",attempts_remaining:5,server_now:"2026-12-17T00:06:00Z"};
const setup=()=>{const c=new QueryClient({defaultOptions:{queries:{retry:false}}});const wrapper=({children}:{children:ReactNode})=><QueryClientProvider client={c}>{children}</QueryClientProvider>;return {c,wrapper};};
beforeEach(()=>{h.uid="a";setStartupAccount("a");h.read.mockReset();sessionStorage.clear();});
afterEach(()=>{setStartupAccount(undefined);vi.useRealTimers();});
it("stalled status is bounded, blocked and recovers without guessing attempts",async()=>{
 vi.useFakeTimers();h.read.mockReturnValue(new Promise(()=>{}));const {c,wrapper}=setup();const hook=renderHook(()=>useOtpAttemptPolicy("b","start"),{wrapper});
 await act(async()=>{await vi.advanceTimersByTimeAsync(6001);});expect(hook.result.current.blocked).toBe(true);expect(hook.result.current.unavailable).toBe(true);expect(h.read).toHaveBeenCalledTimes(1);
 h.read.mockResolvedValue({data:ready,error:null});await act(async()=>{await hook.result.current.refresh();await vi.advanceTimersByTimeAsync(1);});expect(hook.result.current.blocked).toBe(false);hook.unmount();c.clear();
});
it("logout and account switch discard late old observations and query results",async()=>{
 let release!:(v:unknown)=>void;h.read.mockReturnValue(new Promise(r=>release=r));const {c,wrapper}=setup();const hook=renderHook(()=>useOtpAttemptPolicy("b","start"),{wrapper});
 await waitFor(()=>expect(h.read).toHaveBeenCalled());const old=hook.result.current.observe;invalidateStartupAccount();h.uid="other";setStartupAccount("other");h.read.mockResolvedValue({data:ready,error:null});hook.rerender();
 await waitFor(()=>expect(hook.result.current.blocked).toBe(false));await act(async()=>{release({data:{...ready,code:"OTP_LIFETIME_LOCKED",permanent_locked:true},error:null});old({policy_version:2,code:"OTP_LIFETIME_LOCKED",permanent_locked:true});});
 expect(hook.result.current.state?.locked).toBe(false);expect(c.getQueryData(["otp-attempt-status","a","b","start"])).toBeUndefined();hook.unmount();c.clear();
});
it("opaque ID survives uncertain response and remount, acknowledged receipt clears it",async()=>{
 h.read.mockResolvedValue({data:ready,error:null});let {c,wrapper}=setup();const hook=renderHook(()=>useOtpAttemptPolicy("b","start"),{wrapper});await waitFor(()=>expect(hook.result.current.supported).toBe(true));
 const id=hook.result.current.getRequestId();expect(hook.result.current.getRequestId()).toBe(id);expect(sessionStorage.getItem("otp-request:a:b:start")).toBe(id);hook.unmount();c.clear();
 h.read.mockResolvedValue({data:{...ready,request_response:{code:"WRONG_CODE"}},error:null});({c,wrapper}=setup());const again=renderHook(()=>useOtpAttemptPolicy("b","start"),{wrapper});await waitFor(()=>expect(again.result.current.supported).toBe(true));
 expect(h.read.mock.calls.at(-1)?.[1].p_request_id).toBe(id);expect(sessionStorage.getItem("otp-request:a:b:start")).toBeNull();expect(again.result.current.getRequestId()).not.toBe(id);again.unmount();c.clear();
});
it("only an explicitly missing RPC permits old-server compatibility, not auth failures or malformed data",async()=>{
 const {c,wrapper}=setup();h.read.mockResolvedValue({data:null,error:{code:"PGRST202"}});const hook=renderHook(()=>useOtpAttemptPolicy("b","end"),{wrapper});await waitFor(()=>expect(hook.result.current.blocked).toBe(false));expect(hook.result.current.supported).toBe(false);
 for(const response of [{data:null,error:{code:"PGRST301"}},{data:{},error:null}]){h.read.mockResolvedValue(response);await act(async()=>{await hook.result.current.refresh();});await waitFor(()=>expect(hook.result.current.blocked).toBe(true));}
 hook.unmount();c.clear();
});
