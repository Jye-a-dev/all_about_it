"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { normalizeRole, type Role } from "@/config/rbac.config";
import {
  apiFetch,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
  setUnauthorizedHandler,
} from "@/lib/api-client";
import type {
  AuthTokenPair,
  AuthTokensResponse,
  SanitizedUser,
} from "@/types/auth";

export interface AuthContextValue {
  user: SanitizedUser | null;
  role: Role;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginWithGitHub: () => void;
  loginWithDevUsername: (username: string) => Promise<SanitizedUser>;
  setSessionFromTokens: (
    tokens: AuthTokenPair
  ) => Promise<SanitizedUser | null>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<SanitizedUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SanitizedUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshSession = useCallback(async (): Promise<SanitizedUser | null> => {
    setIsLoading(true);
    try {
      const response = await apiFetch<SanitizedUser>("/api/v1/auth/me", {
        method: "GET",
      });
      const normalizedUser: SanitizedUser = {
        ...response.data,
        role: normalizeRole(response.data.role),
      };
      setUser(normalizedUser);
      return normalizedUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setUnauthorizedHandler(() => {
      setUser(null);
    });

    apiFetch<SanitizedUser>("/api/v1/auth/me", { method: "GET" })
      .then((response) => {
        if (!active) return;
        setUser({
          ...response.data,
          role: normalizeRole(response.data.role),
        });
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  const loginWithGitHub = useCallback(() => {
    if (typeof window !== "undefined") {
      // /api/v1/auth/github is a backend 302 OAuth redirect, not a Next.js route
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/api/v1/auth/github";
    }
  }, []);

  const loginWithDevUsername = useCallback(
    async (username: string): Promise<SanitizedUser> => {
      if (process.env.NODE_ENV === "production") {
        throw new Error(
          "Dev username login is disabled in production environments."
        );
      }
      const response = await apiFetch<AuthTokensResponse>(
        "/api/v1/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ dev_username: username }),
        }
      );
      setStoredTokens({
        accessToken: response.data.accessToken,
        refreshToken: response.data.refreshToken,
      });
      const normalizedUser: SanitizedUser = {
        ...response.data.user,
        role: normalizeRole(response.data.user.role),
      };
      setUser(normalizedUser);
      return normalizedUser;
    },
    []
  );

  const setSessionFromTokens = useCallback(
    async (tokens: AuthTokenPair): Promise<SanitizedUser | null> => {
      setStoredTokens(tokens);
      return refreshSession();
    },
    [refreshSession]
  );

  const logout = useCallback(async (): Promise<void> => {
    const tokens = getStoredTokens();
    try {
      await apiFetch<{ loggedOut: boolean }>("/api/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify(
          tokens?.refreshToken ? { refreshToken: tokens.refreshToken } : {}
        ),
      });
    } catch {
      // Clear local session regardless of server logout response
    } finally {
      clearStoredTokens();
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      role: user ? normalizeRole(user.role) : "GUEST",
      isAuthenticated: Boolean(user),
      isLoading,
      loginWithGitHub,
      loginWithDevUsername,
      setSessionFromTokens,
      logout,
      refreshSession,
    }),
    [
      user,
      isLoading,
      loginWithGitHub,
      loginWithDevUsername,
      setSessionFromTokens,
      logout,
      refreshSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
