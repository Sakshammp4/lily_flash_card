"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

interface AuthState {
  accessToken: string | null;
  userId: string | null;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (accessToken: string, userId: string) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({
    accessToken: null,
    userId: null,
    isLoading: true,
  });

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    const userId = localStorage.getItem("user_id");

    // Reject expired tokens so the user is never silently logged in with a stale JWT
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        if (typeof payload.exp === "number" && payload.exp * 1000 < Date.now()) {
          localStorage.removeItem("access_token");
          localStorage.removeItem("user_id");
          setAuth({ accessToken: null, userId: null, isLoading: false });
          return;
        }
      } catch {
        // Malformed token — treat as unauthenticated
        localStorage.removeItem("access_token");
        localStorage.removeItem("user_id");
        setAuth({ accessToken: null, userId: null, isLoading: false });
        return;
      }
    }

    setAuth({ accessToken: token, userId, isLoading: false });
  }, []);

  function login(accessToken: string, userId: string) {
    localStorage.setItem("access_token", accessToken);
    localStorage.setItem("user_id", userId);
    setAuth({ accessToken, userId, isLoading: false });
  }

  function logout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user_id");
    setAuth({ accessToken: null, userId: null, isLoading: false });
  }

  return (
    <AuthContext.Provider
      value={{
        ...auth,
        isAuthenticated: !!auth.accessToken,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
