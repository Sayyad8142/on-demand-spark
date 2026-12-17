import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn(), removeItem: vi.fn(), reload: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getSession: h.getSession, onAuthStateChange: h.onAuthStateChange, signOut: h.signOut },
} }));
vi.mock("@/lib/capacitorStorage", () => ({
  capacitorStorage: { removeItem: h.removeItem },
  reloadSessionFromStorage: h.reload,
  getStorageCacheDebug: () => ({ keys: [], initialized: true, hasSession: false }),
  forcePersistSession: vi.fn(),
}));
vi.mock("@/services/pushRepairCoordinator", () => ({ triggerAutomaticPushRepair: vi.fn() }));

import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ACCOUNT_STORAGE_KEYS } from "@/lib/accountDataCleanup";
import { setStartupAccount } from "@/lib/startupSession";

function RejectedLoginButton() {
  const { user, loading, clearRejectedLoginSession } = useAuth();
  return <><div>{loading ? "Loading" : user ? `Signed in ${user.id}` : "Signed out"}</div><button onClick={() => void clearRejectedLoginSession()}>Reject login</button></>;
}
function view() {
  const client = new QueryClient();
  return render(<QueryClientProvider client={client}><AuthProvider><RejectedLoginButton /></AuthProvider></QueryClientProvider>);
}

beforeEach(() => {
  setStartupAccount(undefined);
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  const user = { id: "rejected-user" };
  h.getSession.mockResolvedValue({ data: { session: { user, access_token: "isolated-test-token", expires_at: Math.floor(Date.now() / 1000) + 3600 } }, error: null });
  h.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  h.reload.mockResolvedValue(undefined);
  h.removeItem.mockResolvedValue(undefined);
  localStorage.setItem("didi-worker-session", "isolated-test-session");
  localStorage.setItem("didi-worker-auth-draft-v1", "isolated-test-draft");
});
afterEach(cleanup);

describe("rejected login local cleanup", () => {
  it.each(["returned error", "thrown error"] as const)("%s still clears identity and storage and scopes logout locally", async failure => {
    if (failure === "returned error") h.signOut.mockResolvedValue({ error: new Error("offline") });
    else h.signOut.mockRejectedValue(new Error("offline"));
    view();
    await waitFor(() => expect(screen.getByText("Signed in rejected-user")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Reject login" }));
    await waitFor(() => expect(screen.getByText("Signed out")).toBeInTheDocument());
    expect(h.signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
    await waitFor(() => expect(h.removeItem).toHaveBeenCalledTimes(ACCOUNT_STORAGE_KEYS.length));
    expect(localStorage.getItem("didi-worker-session")).toBeNull();
    expect(localStorage.getItem("didi-worker-auth-draft-v1")).toBeNull();
  });
});
