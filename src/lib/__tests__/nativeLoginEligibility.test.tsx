import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => ({ verify: vi.fn(), otp: vi.fn(), revalidate: vi.fn(), clearRejected: vi.fn(), saveToken: vi.fn(), toast: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { verifyOtp: h.verify, signInWithOtp: h.otp, signOut: vi.fn() } } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ clearRejectedLoginSession: h.clearRejected }) }));
vi.mock("@/lib/loginEligibility", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/loginEligibility")>();
  return { ...actual, revalidateSignInEligibility: h.revalidate };
});

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => null });
Object.defineProperty(window, "Capacitor", { configurable: true, value: { Plugins: { AuthBridge: { saveToken: h.saveToken } } } });

async function view() {
  const { default: OtpVerify } = await import("@/pages/OtpVerify");
  return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={[{ pathname: "/otp-verify", state: { phone: "9876543210", mode: "signin" } }]}><Routes>
    <Route path="/otp-verify" element={<OtpVerify />} />
    <Route path="/auth" element={<div>Auth screen</div>} />
    <Route path="/home" element={<div>Home screen</div>} />
  </Routes></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  h.verify.mockResolvedValue({ data: { user: { id: "native-user" }, session: { access_token: "isolated-native-test-token" } }, error: null });
  h.revalidate.mockResolvedValue("eligible");
  h.clearRejected.mockResolvedValue(undefined);
  h.saveToken.mockResolvedValue(undefined);
});
afterEach(async () => {
  cleanup();
  // input-otp intentionally schedules uncancelled 0/10/50 ms selection mirrors.
  await new Promise(resolve => setTimeout(resolve, 60));
});

describe("Android native sign-in eligibility path", () => {
  it("revalidates the verified session before saving its native token and opening Home", async () => {
    const page = await view();
    const input = page.container.querySelector<HTMLInputElement>("input[inputmode='numeric']");
    if (!input) throw new Error("OTP input missing");
    fireEvent.change(input, { target: { value: "123456" } });
    await waitFor(() => expect(screen.getByText("Home screen")).toBeInTheDocument());
    expect(h.verify).toHaveBeenCalledOnce();
    expect(h.revalidate).toHaveBeenCalledOnce();
    expect(h.saveToken).toHaveBeenCalledExactlyOnceWith({ token: "isolated-native-test-token" });
    expect(h.revalidate.mock.invocationCallOrder[0]).toBeLessThan(h.saveToken.mock.invocationCallOrder[0]);
    expect(h.clearRejected).not.toHaveBeenCalled();
  });

  it.each(["restricted", "not_registered", "recovery_required"] as const)("%s never saves the rejected native token", async status => {
    h.revalidate.mockResolvedValue(status);
    const page = await view();
    const input = page.container.querySelector<HTMLInputElement>("input[inputmode='numeric']");
    if (!input) throw new Error("OTP input missing");
    fireEvent.change(input, { target: { value: "123456" } });
    await waitFor(() => expect(screen.getByText("Auth screen")).toBeInTheDocument());
    expect(h.clearRejected).toHaveBeenCalledOnce();
    expect(h.saveToken).not.toHaveBeenCalled();
    expect(screen.queryByText("Home screen")).toBeNull();
  });
});
