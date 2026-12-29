import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ own: vi.fn(), send: vi.fn() }));
vi.mock("@/lib/ownWorker", () => ({ ownWorkerId: h.own }));
vi.mock("@/lib/workerHeartbeat", () => ({ sendWorkerHeartbeat: h.send }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
import { useWorkerHeartbeat } from "../useWorkerHeartbeat";
import { setStartupAccount, STARTUP_RECOVERY } from "@/lib/startupSession";
beforeEach(() => { vi.useFakeTimers(); setStartupAccount(undefined); h.own.mockReset(); h.send.mockReset(); h.send.mockResolvedValue(true); });
afterEach(() => { vi.useRealTimers(); setStartupAccount(undefined); });
const tick = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
it("starts with the account, without needing profile settlement, and sends only its resolved worker", async () => {
  h.own.mockResolvedValue("wa"); const hook = renderHook(() => useWorkerHeartbeat("a")); await tick();
  expect(h.send).toHaveBeenCalledWith("wa", "open", undefined, "a");
  await act(async () => { document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new CustomEvent(STARTUP_RECOVERY, { detail: { userId: "a" } })); });
  expect(h.send).toHaveBeenCalledTimes(1); hook.unmount();
});
it("never sends a delayed worker-A identity after switching to worker B", async () => {
  setStartupAccount("a"); let resolveA!: (id: string) => void;
  h.own.mockImplementation((uid: string) => uid === "a" ? new Promise(r => { resolveA = r; }) : Promise.resolve("wb"));
  const hook = renderHook(({ uid }) => useWorkerHeartbeat(uid), { initialProps: { uid: "a" } }); await tick();
  setStartupAccount("b"); hook.rerender({ uid: "b" }); await tick();
  await act(async () => { resolveA("wa"); });
  expect(h.send).toHaveBeenCalledTimes(1); expect(h.send).toHaveBeenCalledWith("wb", "login", undefined, "b"); hook.unmount();
});
it("retries a failed heartbeat finitely instead of looping", async () => {
  h.own.mockResolvedValue("wa"); h.send.mockResolvedValue(false);
  const hook = renderHook(() => useWorkerHeartbeat("a")); await tick(); await tick(2_001); await tick(5_001); await tick(100_000);
  expect(h.send).toHaveBeenCalledTimes(3); hook.unmount();
});it('does not send background or network-offline interval heartbeats', async () => {
  h.own.mockResolvedValue('wa'); const hook=renderHook(()=>useWorkerHeartbeat('a'));await tick();
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});act(()=>document.dispatchEvent(new Event('visibilitychange')));await tick(3_600_000);expect(h.send).toHaveBeenCalledTimes(1);
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});Object.defineProperty(navigator,'onLine',{configurable:true,value:false});act(()=>document.dispatchEvent(new Event('visibilitychange')));await tick(3_600_000);expect(h.send).toHaveBeenCalledTimes(1);hook.unmount();
  Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});
});
