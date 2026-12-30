import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const h = vi.hoisted(() => ({ otp: vi.fn(), password: vi.fn(), rpc: vi.fn(), request: vi.fn(), toast: vi.fn(), scan: vi.fn(), lookup: vi.fn(), user: null as null | { id: string } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc, auth: { signInWithOtp: h.otp, signInWithPassword: h.password } } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: h.user, loading: false }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock("@/lib/passbookScan", () => ({ hasNativePassbookScanner: () => true, scanPassbook: h.scan }));
vi.mock("@/lib/passbookDirectory", () => ({ lookupIfsc: h.lookup }));
vi.mock("@/components/CommunityPicker", () => ({ CommunityPicker: ({ onChange }: { onChange: (value: string) => void }) => <select aria-label="Community" onChange={e => onChange(e.target.value)}><option value="">Choose</option><option value="phf">PHF</option></select> }));

vi.mock('@/hooks/usePayoutOnboardingConfig', () => ({ usePayoutOnboardingConfig: () => ({ data: { collect_worker_upi: false, bank_required: false, execution_enabled: false, message: 'RazorpayX service renewal pending' } }) }));
import Auth from "@/pages/Auth";

function view(entry="/") {
  return render(<MemoryRouter initialEntries={[entry]}><Routes>
    <Route path="/" element={<Auth />} />
    <Route path="/otp-verify" element={<div>OTP verification screen</div>} />
    <Route path="/home" element={<div>Home screen</div>} />
  </Routes></MemoryRouter>);
}
function phoneInput(container: HTMLElement) {
  const input = container.querySelector<HTMLInputElement>("#signin-phone");
  if (!input) throw new Error("sign-in phone missing");
  return input;
}
async function submitPhone(container: HTMLElement, phone = "9876543210") {
  fireEvent.change(phoneInput(container), { target: { value: phone } });
  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  h.user = null;
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  h.rpc.mockImplementation(() => ({ abortSignal: h.request }));
  h.request.mockResolvedValue({ data: { contract_version: 1, status: "eligible" }, error: null });
  h.otp.mockResolvedValue({ error: null });
  h.lookup.mockResolvedValue(null);
});
afterEach(()=>{cleanup();vi.unstubAllEnvs();});

describe("sign-in validates account before OTP", () => {
  it("checks first, then sends once and opens the existing OTP screen", async () => {
    const page = view();
    await submitPhone(page.container);
    await waitFor(() => expect(screen.getByText("OTP verification screen")).toBeInTheDocument());
    expect(h.rpc).toHaveBeenCalledWith("check_worker_login_eligibility", { p_phone: "+919876543210" });
    expect(h.otp).toHaveBeenCalledExactlyOnceWith({ phone: "+919876543210" });
    expect(h.rpc.mock.invocationCallOrder[0]).toBeLessThan(h.otp.mock.invocationCallOrder[0]);
  });

  it("shows Checking account and Sending OTP only in their respective stages", async () => {
    let resolveCheck!: (value: unknown) => void;
    let resolveOtp!: (value: unknown) => void;
    h.request.mockReturnValue(new Promise(resolve => { resolveCheck = resolve; }));
    h.otp.mockReturnValue(new Promise(resolve => { resolveOtp = resolve; }));
    const page = view();
    await submitPhone(page.container);
    expect(await screen.findByRole("button", { name: "Checking account..." })).toBeDisabled();
    expect(h.otp).not.toHaveBeenCalled();
    resolveCheck({ data: { contract_version: 1, status: "eligible" }, error: null });
    expect(await screen.findByRole("button", { name: "Sending OTP..." })).toBeDisabled();
    resolveOtp({ error: null });
    await waitFor(() => expect(screen.getByText("OTP verification screen")).toBeInTheDocument());
  });

  it("unregistered number gets zero OTP requests and automatic prefilled signup without a red toast", async () => {
    h.request.mockResolvedValue({ data: { contract_version: 1, status: "not_registered" }, error: null });
    const page = view();
    await submitPhone(page.container);
    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent("Account not registered");
    expect(notice).toHaveTextContent("Please create an account to continue.");
    expect(page.container.querySelector("#signup-phone")).toHaveValue("9876543210");
    expect(screen.getByRole("tab", { name: /Create new account/ })).toHaveAttribute("data-state", "active");
    expect(h.otp).not.toHaveBeenCalled();
    expect(h.toast).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("OTP verification screen")).toBeNull();
  });

  it("clears the signup handoff message when the number or tab changes", async () => {
    h.request.mockResolvedValue({ data: { contract_version: 1, status: "not_registered" }, error: null });
    const page = view();
    await submitPhone(page.container);
    await screen.findByRole("status");
    fireEvent.change(page.container.querySelector("#signup-phone")!, { target: { value: "9876543211" } });
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Login to your account" }), { button: 0, ctrlKey: false });
    await submitPhone(page.container, "9876543211");
    await screen.findByRole("status");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Login to your account" }), { button: 0, ctrlKey: false });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("restores a post-OTP unregistered rejection directly into prefilled signup", async () => {
    localStorage.setItem("didi-worker-auth-draft-v1", JSON.stringify({ activeTab: "signup", signInPhone: "9876543210", signUpPhone: "9876543210", signInIssue: "not_registered" }));
    const page = view();
    expect(await screen.findByRole("status")).toHaveTextContent("Please create an account to continue.");
    expect(page.container.querySelector("#signup-phone")).toHaveValue("9876543210");
    expect(screen.getByRole("tab", { name: /Create new account/ })).toHaveAttribute("data-state", "active");
    expect(h.toast).not.toHaveBeenCalled();
    expect(h.otp).not.toHaveBeenCalled();
  });

  it("restricted account gets support and zero OTP requests", async () => {
    h.request.mockResolvedValue({ data: { contract_version: 1, status: "restricted" }, error: null });
    const page = view();
    await submitPhone(page.container);
    expect(await screen.findByRole("alert")).toHaveTextContent("Account restricted");
    expect(screen.getByRole("link", { name: "Contact Support" })).toHaveAttribute("href", "tel:8008180018");
    expect(h.otp).not.toHaveBeenCalled();
  });

  it("invalid number makes neither an eligibility nor an OTP request", async () => {
    const page = view();
    await submitPhone(page.container, "12345");
    await waitFor(() => expect(h.toast).toHaveBeenCalled());
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.otp).not.toHaveBeenCalled();
  });

  it("network failure is not misreported as unregistered and sends zero OTP", async () => {
    h.request.mockRejectedValue(new Error("offline"));
    const page = view();
    await submitPhone(page.container);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to check your account. Please try again.");
    expect(alert).not.toHaveTextContent("Account not registered");
    expect(within(alert).getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(h.toast).not.toHaveBeenCalled();
    expect(h.otp).not.toHaveBeenCalled();
  });

  it("rapid repeated taps cannot duplicate eligibility or OTP requests", async () => {
    let resolveCheck!: (value: unknown) => void;
    h.request.mockReturnValue(new Promise(resolve => { resolveCheck = resolve; }));
    const page = view();
    fireEvent.change(phoneInput(page.container), { target: { value: "9876543210" } });
    const button = screen.getByRole("button", { name: "Send OTP" });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    resolveCheck({ data: { contract_version: 1, status: "eligible" }, error: null });
    await waitFor(() => expect(h.otp).toHaveBeenCalledOnce());
    expect(h.request).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.getByText("OTP verification screen")).toBeInTheDocument());
    expect(h.otp).toHaveBeenCalledOnce();
  });

  it("leaving during a pending OTP send cannot overlap requests or navigate late", async () => {
    let resolveOtp!: (value: { error: null }) => void;
    h.otp.mockReturnValueOnce(new Promise(resolve => { resolveOtp = resolve; }));
    const page = view();
    await submitPhone(page.container);
    expect(await screen.findByRole("button", { name: "Sending OTP..." })).toBeDisabled();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Create new account/ }), { button: 0, ctrlKey: false });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Login to your account" }), { button: 0, ctrlKey: false });
    const retry = await screen.findByRole("button", { name: "Send OTP" });
    fireEvent.click(retry);
    expect(h.otp).toHaveBeenCalledOnce();
    await act(async () => { resolveOtp({ error: null }); await Promise.resolve(); });
    expect(screen.queryByText("OTP verification screen")).toBeNull();
    expect(h.otp).toHaveBeenCalledOnce();
    fireEvent.click(await screen.findByRole("button", { name: "Send OTP" }));
    await waitFor(() => expect(screen.getByText("OTP verification screen")).toBeInTheDocument());
    expect(h.otp).toHaveBeenCalledTimes(2);
  });

  it("signup still requests OTP without the sign-in eligibility check", async () => {
    vi.stubEnv("VITE_BANK_VERIFICATION_STAGING","approved");vi.stubEnv("VITE_SUPABASE_URL","https://isolated.example.test");
    const page = view();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Create new account/ }), { button: 0, ctrlKey: false });
    const input = (id: string) => page.container.querySelector<HTMLInputElement>(`#${id}`)!;
    await waitFor(() => expect(input("signup-name")).not.toBeNull());
    fireEvent.change(input("signup-name"), { target: { value: "Asha Rao" } });
    fireEvent.change(input("signup-phone"), { target: { value: "9876543210" } });
    fireEvent.change(screen.getByLabelText("Community"), { target: { value: "phf" } });
    fireEvent.click(screen.getByRole("button", { name: /Maid/ }));
    fireEvent.click(screen.getByRole("button", { name: "Verify phone & continue" }));
    await waitFor(() => expect(h.otp).toHaveBeenCalledOnce());
    expect(h.request).not.toHaveBeenCalled();
  });

  it("switching to signup cancels the pending check and a late eligible answer sends no OTP", async () => {
    let resolveCheck!: (value: unknown) => void;
    h.request.mockReturnValue(new Promise(resolve => { resolveCheck = resolve; }));
    const page = view();
    await submitPhone(page.container);
    await waitFor(() => expect(h.request).toHaveBeenCalledOnce());
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Create new account/ }), { button: 0, ctrlKey: false });
    await act(async () => { resolveCheck({ data: { contract_version: 1, status: "eligible" }, error: null }); await Promise.resolve(); });
    expect(h.otp).not.toHaveBeenCalled();
    await waitFor(() => expect(page.container.querySelector("#signup-name")).not.toBeNull());
  });

  it("unmounting cancels the pending check and a late eligible answer sends no OTP", async () => {
    let resolveCheck!: (value: unknown) => void;
    h.request.mockReturnValue(new Promise(resolve => { resolveCheck = resolve; }));
    const page = view();
    await submitPhone(page.container);
    await waitFor(() => expect(h.request).toHaveBeenCalledOnce());
    page.unmount();
    await act(async () => { resolveCheck({ data: { contract_version: 1, status: "eligible" }, error: null }); await Promise.resolve(); });
    expect(h.otp).not.toHaveBeenCalled();
  });

  it("former reviewer phone follows normal eligibility/OTP and never password login",async()=>{const page=view();await submitPhone(page.container,'9999999999');await waitFor(()=>expect(h.otp).toHaveBeenCalledOnce());expect(h.password).not.toHaveBeenCalled();expect(h.rpc).toHaveBeenCalledWith('check_worker_login_eligibility',{p_phone:'+919999999999'});});
  it("an existing authenticated session still redirects without either request", async () => {
    h.user = { id: "existing-user" };
    view();
    await waitFor(() => expect(screen.getByText("Home screen")).toBeInTheDocument());
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.otp).not.toHaveBeenCalled();
  });
  it('confirmed fresh-registration entry stays on signup despite an existing session and saved login tab',async()=>{
    h.user={id:'existing-user'};localStorage.setItem('didi-worker-auth-draft-v1',JSON.stringify({activeTab:'signin'}));
    view('/?reauthenticate=1&registration=1');
    await waitFor(()=>expect(screen.getByRole('tab',{name:/Create new account/})).toHaveAttribute('data-state','active'));
    expect(screen.queryByText('Home screen')).toBeNull();expect(h.otp).not.toHaveBeenCalled();expect(h.rpc).not.toHaveBeenCalled();
  });
});
