import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { AuthContext, useAuth, type AuthContextType } from "@/contexts/authContextValue";
import { useAuth as compatibilityHook } from "@/hooks/useAuth";

afterEach(cleanup);

function value(loading = false): AuthContextType {
  return {
    user: null, session: null, loading,
    signOut: vi.fn(async () => {}),
    clearRejectedLoginSession: vi.fn(async () => {}),
    refreshSession: vi.fn(async () => null),
  };
}

describe("shared authentication context", () => {
  it("keeps compatibility consumers on the same context and propagates updates", () => {
    expect(compatibilityHook).toBe(useAuth);
    let current = value(true);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <AuthContext.Provider value={current}>{children}</AuthContext.Provider>
    );
    const { result, rerender } = renderHook(() => compatibilityHook(), { wrapper });
    expect(result.current).toBe(current);
    current = value(false);
    rerender();
    expect(result.current).toBe(current);
    expect(result.current.loading).toBe(false);
  });

  it("still rejects consumers outside a provider rather than fabricating a session", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => renderHook(() => useAuth())).toThrow("useAuth must be used within an AuthProvider");
    } finally {
      errors.mockRestore();
    }
  });
});