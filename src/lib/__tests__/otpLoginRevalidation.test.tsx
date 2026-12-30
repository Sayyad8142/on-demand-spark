import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => ({ verify: vi.fn(), otp: vi.fn(), signOut: vi.fn(), clearRejected: vi.fn(), check: vi.fn(), revalidate: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { verifyOtp: h.verify, signInWithOtp: h.otp, signOut: h.signOut, getSession: async()=>({data:{session:null},error:null}) } } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ clearRejectedLoginSession: h.clearRejected }) }));
vi.mock("@/lib/loginEligibility", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/loginEligibility")>();
  return { ...actual, checkSignInEligibility: h.check, revalidateSignInEligibility: h.revalidate };
});

import OtpVerify from "@/pages/OtpVerify";

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => null });

function view(mode: "signin" | "signup" = "signin") {
  const state = mode === "signin" ? { phone: "9876543210", mode } : {
    phone: "9876543210", mode,
    signUpData: { fullName: "Asha Rao", community: "phf", services: ["maid"], cuisineTags: [] },
  };
  return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={[{ pathname: "/otp-verify", state }]}><Routes>
    <Route path="/otp-verify" element={<OtpVerify />} />
    <Route path="/auth" element={<div>Auth screen</div>} />
    <Route path="/home" element={<div>Home screen</div>} />
    <Route path="/availability" element={<div>Availability screen</div>} />
  </Routes></MemoryRouter></QueryClientProvider>);
}
function enterOtp(container: HTMLElement, otp = "123456") {
  const input = container.querySelector<HTMLInputElement>("input[inputmode='numeric']");
  if (!input) throw new Error("OTP input missing");
  fireEvent.change(input, { target: { value: otp } });
}
async function viewReadyToResend(mode: "signin" | "signup" = "signin") {
  vi.useFakeTimers();
  const page = view(mode);
  for (let second = 0; second < 30; second += 1) {
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
  }
  vi.useRealTimers();
  return page;
}

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  h.verify.mockResolvedValue({ data: { user: { id: "user-1" }, session: null }, error: null });
  h.signOut.mockResolvedValue({ error: null });
  h.clearRejected.mockResolvedValue(undefined);
  h.otp.mockResolvedValue({ error: null });
  h.check.mockResolvedValue("eligible");
  h.revalidate.mockResolvedValue("eligible");
});
afterEach(() => { vi.useRealTimers(); cleanup(); });

describe("OTP sign-in revalidation and resend", () => {
  it.each(["Incorrect verification code", "Token has expired"])('keeps a refused Supabase code on the OTP screen: %s', async message => {
    h.verify.mockResolvedValue({ data: { user: null, session: null }, error: { message } });
    const page = view();
    enterOtp(page.container);
    await waitFor(() => expect(h.toast).toHaveBeenCalled());
    expect(h.verify).toHaveBeenCalledExactlyOnceWith({ phone: "+919876543210", token: "123456", type: "sms" });
    expect(h.revalidate).not.toHaveBeenCalled();
    expect(screen.queryByText("Home screen")).toBeNull();
    expect(page.container.querySelector("input[inputmode='numeric']")).toHaveValue("");
  });

  it("registered worker verifies and revalidates before Home", async () => {
    const page = view();
    enterOtp(page.container);
    await waitFor(() => expect(screen.getByText("Home screen")).toBeInTheDocument());
    expect(h.verify).toHaveBeenCalledOnce();
    expect(h.revalidate).toHaveBeenCalledOnce();
    expect(h.verify.mock.invocationCallOrder[0]).toBeLessThan(h.revalidate.mock.invocationCallOrder[0]);
    expect(h.clearRejected).not.toHaveBeenCalled();
  });

  it.each(["not_registered", "restricted", "recovery_required"] as const)("post-verification %s cleans the session and blocks Home", async status => {
    h.revalidate.mockResolvedValue(status);
    const page = view();
    enterOtp(page.container);
    await waitFor(() => expect(screen.getByText("Auth screen")).toBeInTheDocument());
    expect(h.clearRejected).toHaveBeenCalledOnce();
    expect(screen.queryByText("Home screen")).toBeNull();
    const draft = JSON.parse(localStorage.getItem("didi-worker-auth-draft-v1")!);
    expect(draft).toMatchObject({ activeTab: status === "not_registered" ? "signup" : "signin", signInPhone: "9876543210", signInIssue: status });
    if (status === "not_registered") expect(draft.signUpPhone).toBe("9876543210");
    expect(h.toast).not.toHaveBeenCalled();
  });

  it("post-verification server failure fails closed instead of allowing access", async () => {
    h.revalidate.mockRejectedValue(new Error("server unavailable"));
    const page = view();
    enterOtp(page.container);
    await waitFor(() => expect(screen.getByText("Auth screen")).toBeInTheDocument());
    expect(h.clearRejected).toHaveBeenCalledOnce();
    expect(JSON.parse(localStorage.getItem("didi-worker-auth-draft-v1")!).signInIssue).toBe("unavailable");
  });

  it("resend rechecks first and sends for an eligible account", async () => {
    await viewReadyToResend();
    fireEvent.click(screen.getByRole("button", { name: "Resend OTP" }));
    await waitFor(() => expect(h.otp).toHaveBeenCalledOnce());
    expect(h.check).toHaveBeenCalledWith("+919876543210", expect.any(AbortSignal));
    expect(h.check.mock.invocationCallOrder[0]).toBeLessThan(h.otp.mock.invocationCallOrder[0]);
  });

  it.each(["not_registered", "restricted"] as const)("resend %s produces zero OTP requests", async status => {
    h.check.mockResolvedValue(status);
    await viewReadyToResend();
    fireEvent.click(screen.getByRole("button", { name: "Resend OTP" }));
    await waitFor(() => expect(screen.getByText("Auth screen")).toBeInTheDocument());
    expect(h.otp).not.toHaveBeenCalled();
  });

  it("resend network failure produces zero OTP requests and stays retryable", async () => {
    h.check.mockRejectedValue(new Error("timeout"));
    await viewReadyToResend();
    fireEvent.click(screen.getByRole("button", { name: "Resend OTP" }));
    await waitFor(() => expect(h.toast).toHaveBeenCalled());
    expect(h.otp).not.toHaveBeenCalled();
    expect(screen.queryByText("Auth screen")).toBeNull();
    expect(screen.getByRole("button", { name: "Resend OTP" })).toBeEnabled();
  });

  it("rapid resend taps share one check and one OTP request", async () => {
    let resolve!: (value: string) => void;
    h.check.mockReturnValue(new Promise(r => { resolve = r; }));
    await viewReadyToResend();
    const button = screen.getByRole("button", { name: "Resend OTP" });
    fireEvent.click(button); fireEvent.click(button); fireEvent.click(button);
    resolve("eligible");
    await waitFor(() => expect(h.otp).toHaveBeenCalledOnce());
    expect(h.check).toHaveBeenCalledOnce();
  });

  it("Back abandons a pending resend and an eligible late answer cannot send OTP", async () => {
    let resolve!: (value: string) => void;
    h.check.mockReturnValue(new Promise(r => { resolve = r; }));
    await viewReadyToResend();
    fireEvent.click(screen.getByRole("button", { name: "Resend OTP" }));
    expect(h.check).toHaveBeenCalledOnce();
    const signal = h.check.mock.calls[0][1] as AbortSignal;
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await act(async () => { resolve("eligible"); await Promise.resolve(); });
    expect(signal.aborted).toBe(true);
    expect(h.otp).not.toHaveBeenCalled();
    expect(screen.getByText("Auth screen")).toBeInTheDocument();
  });

  it("signup resend remains independent of login eligibility", async () => {
    await viewReadyToResend("signup");
    fireEvent.click(screen.getByRole("button", { name: "Resend OTP" }));
    await waitFor(() => expect(h.otp).toHaveBeenCalledOnce());
    expect(h.check).not.toHaveBeenCalled();
  });
});
