import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDeferredResume } from "../deferredResume";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
describe("permission resume task ownership", () => {
  it("coalesces repeated resumes without postponing the original check", () => {
    const check = vi.fn(), task = createDeferredResume(check, 700);
    task.schedule(); vi.advanceTimersByTime(600); task.schedule();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(100); expect(check).toHaveBeenCalledOnce();
  });
  it("leaving the foreground or unmounting cancels the pending check", () => {
    const check = vi.fn(), task = createDeferredResume(check, 700);
    task.schedule(); task.cancel(); vi.advanceTimersByTime(700);
    expect(check).not.toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0);
  });
  it("a later real resume can schedule again after cancellation or completion", () => {
    const check = vi.fn(), task = createDeferredResume(check, 700);
    task.schedule(); task.cancel(); task.schedule(); vi.advanceTimersByTime(700);
    task.schedule(); vi.advanceTimersByTime(700);
    expect(check).toHaveBeenCalledTimes(2);
  });
  it("ten rapid resume signals create only two tasks for the two existing permission owners", () => {
    const first = vi.fn(), second = vi.fn();
    const owners = [createDeferredResume(first, 700), createDeferredResume(second, 700)];
    for (let i = 0; i < 10; i++) owners.forEach(owner => owner.schedule());
    expect(vi.getTimerCount()).toBe(2);
    owners.forEach(owner => owner.cancel());
    vi.advanceTimersByTime(700);
    expect(first).not.toHaveBeenCalled(); expect(second).not.toHaveBeenCalled();
  });
});