import { describe, it, expect, vi } from "vitest";
import { createNotificationLanguageSync, toNotificationLanguage } from "../notificationLanguageSync";

function setup(initial = "en", fail = false) {
  let lang = initial;
  let langCb: (l: string) => void = () => {};
  let sessCb: (id: string | null) => void = () => {};
  const send = vi.fn(async (_l: string) => ({ error: fail ? new Error("x") : null }));
  createNotificationLanguageSync({
    getLanguage: () => lang,
    onLanguageChanged: (cb) => { langCb = cb; },
    onSession: (cb) => { sessCb = cb; },
    send,
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { send, flush, signIn: (id: string | null) => sessCb(id), change: (l: string) => { lang = l; langCb(l); } };
}

describe("notification language sync", () => {
  it("defaults to English only for missing/unsupported values", () => {
    expect(toNotificationLanguage(undefined)).toBe("en");
    expect(toNotificationLanguage("fr")).toBe("en");
    expect(toNotificationLanguage("hi-IN")).toBe("hi");
    expect(toNotificationLanguage("te")).toBe("te");
  });
  it("sends nothing when signed out", async () => {
    const t = setup("hi"); t.signIn(null); t.change("te"); await t.flush();
    expect(t.send).not.toHaveBeenCalled();
  });
  it("sends saved language on sign-in and each change, without duplicates", async () => {
    const t = setup("hi");
    t.signIn("u1"); await t.flush();
    t.signIn("u1"); await t.flush();
    expect(t.send.mock.calls.map((c) => c[0])).toEqual(["hi"]);
    t.change("te"); await t.flush();
    t.change("te"); await t.flush();
    expect(t.send.mock.calls.map((c) => c[0])).toEqual(["hi", "te"]);
  });
  it("retries after a failure on the next trigger", async () => {
    const t = setup("te", true);
    t.signIn("u1"); await t.flush(); t.signIn("u1"); await t.flush();
    expect(t.send).toHaveBeenCalledTimes(2);
  });
  it("re-sends for a different login", async () => {
    const t = setup("hi");
    t.signIn("u1"); await t.flush(); t.signIn(null); t.signIn("u2"); await t.flush();
    expect(t.send).toHaveBeenCalledTimes(2);
  });
});
