import { createContext, useContext } from "react";
import type { User, Session } from "@supabase/supabase-js";

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  authUnavailable?: boolean;
  retryAuth?: () => void;
  signOut: () => Promise<void>;
  clearRejectedLoginSession: () => Promise<void>;
  refreshSession: () => Promise<Session | null>;
}

// Keep context identity outside the provider's React Refresh boundary.
// Provider updates must not leave existing hook consumers reading another context.
export const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}