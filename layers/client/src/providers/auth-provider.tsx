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
import { usePathname, useRouter } from "next/navigation";
import {
  canAccessRoute,
  normalizeRole,
  type Role,
} from "@/config/rbac.config";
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
  EmailOtpRequestResponse,
  SanitizedUser,
} from "@/types/auth";

export interface AuthContextValue {
  user: SanitizedUser | null;
  role: Role;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAuthModalOpen: boolean;
  authModalRedirect?: string;
  openAuthModal: (redirectPath?: string) => void;
  closeAuthModal: () => void;
  loginWithGitHub: (redirectPath?: string) => void;
  loginWithGoogle: (redirectPath?: string) => void;
  requestEmailOtp: (email: string) => Promise<EmailOtpRequestResponse>;
  verifyEmailOtp: (email: string, code: string) => Promise<SanitizedUser>;
  loginWithDevUsername: (username: string) => Promise<SanitizedUser>;
  setSessionFromTokens: (
    tokens: AuthTokenPair
  ) => Promise<SanitizedUser | null>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<SanitizedUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeClientRedirect(raw?: string): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  return trimmed;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || "/";

  const [user, setUser] = useState<SanitizedUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalRedirect, setAuthModalRedirect] = useState<
    string | undefined
  >(undefined);

  const openAuthModal = useCallback((redirectPath?: string) => {
    setAuthModalRedirect(redirectPath);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setAuthModalRedirect(undefined);
  }, []);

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
      if (!canAccessRoute("GUEST", pathname)) {
        router.replace(`/401?redirect=${encodeURIComponent(pathname)}`);
      }
    });

    const stored = getStoredTokens();
    if (!stored?.accessToken) {
      Promise.resolve().then(() => {
        if (!active) return;
        setUser(null);
        setIsLoading(false);
      });
      return () => {
        active = false;
        setUnauthorizedHandler(null);
      };
    }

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
  }, [pathname, router]);

  const loginWithGitHub = useCallback((redirectPath?: string) => {
    if (typeof window !== "undefined") {
      const target = sanitizeClientRedirect(redirectPath);
      const query = new URLSearchParams({ redirect: target }).toString();
      // /api/v1/auth/github is a backend 302 OAuth redirect, not a Next.js route
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/api/v1/auth/github?${query}`;
    }
  }, []);

  const loginWithGoogle = useCallback((redirectPath?: string) => {
    if (typeof window !== "undefined") {
      const target = sanitizeClientRedirect(redirectPath);
      const query = new URLSearchParams({ redirect: target }).toString();
      // /api/v1/auth/google is a backend 302 OAuth redirect, not a Next.js route
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/api/v1/auth/google?${query}`;
    }
  }, []);

  const requestEmailOtp = useCallback(
    async (email: string): Promise<EmailOtpRequestResponse> => {
      const response = await apiFetch<EmailOtpRequestResponse>(
        "/api/v1/auth/email/request-otp",
        {
          method: "POST",
          body: JSON.stringify({ email: email.trim().toLowerCase() }),
        }
      );
      return response.data;
    },
    []
  );

  const verifyEmailOtp = useCallback(
    async (email: string, code: string): Promise<SanitizedUser> => {
      const response = await apiFetch<AuthTokensResponse>(
        "/api/v1/auth/email/verify-otp",
        {
          method: "POST",
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            code: code.trim().toUpperCase(),
          }),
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
      isAuthModalOpen,
      authModalRedirect,
      openAuthModal,
      closeAuthModal,
      loginWithGitHub,
      loginWithGoogle,
      requestEmailOtp,
      verifyEmailOtp,
      loginWithDevUsername,
      setSessionFromTokens,
      logout,
      refreshSession,
    }),
    [
      user,
      isLoading,
      isAuthModalOpen,
      authModalRedirect,
      openAuthModal,
      closeAuthModal,
      loginWithGitHub,
      loginWithGoogle,
      requestEmailOtp,
      verifyEmailOtp,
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
