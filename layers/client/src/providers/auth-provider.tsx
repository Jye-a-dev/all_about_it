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
import { sanitizeRedirectPath } from "@/lib/security-guard";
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
  openAuthModal: (redirectPath?: string) => void;
  loginWithGitHub: (redirectPath?: string, rememberMe?: boolean) => void;
  loginWithGoogle: (redirectPath?: string, rememberMe?: boolean) => void;
  requestEmailOtp: (email: string) => Promise<EmailOtpRequestResponse>;
  verifyEmailOtp: (
    email: string,
    code: string,
    options?: { rememberMe?: boolean; displayName?: string }
  ) => Promise<SanitizedUser>;
  loginWithDevUsername: (username: string) => Promise<SanitizedUser>;
  setSessionFromTokens: (
    tokens: AuthTokenPair,
    rememberMe?: boolean
  ) => Promise<SanitizedUser | null>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<SanitizedUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function extractSanitizedUser(payload: unknown): SanitizedUser | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const root = payload as Record<string, unknown>;
  const dataLevel =
    root.data && typeof root.data === "object"
      ? (root.data as Record<string, unknown>)
      : root;
  const candidate =
    dataLevel.user && typeof dataLevel.user === "object"
      ? (dataLevel.user as Record<string, unknown>)
      : dataLevel;

  if (typeof candidate.id !== "string" || typeof candidate.username !== "string") {
    return null;
  }

  return {
    ...(candidate as unknown as SanitizedUser),
    role: normalizeRole(
      typeof candidate.role === "string" ? candidate.role : undefined
    ),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || "/";

  const [user, setUser] = useState<SanitizedUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const openAuthModal = useCallback(
    (redirectPath?: string) => {
      const target = sanitizeRedirectPath(redirectPath ?? pathname);
      const query = target !== "/" ? `?redirect=${encodeURIComponent(target)}` : "";
      router.push(`/login${query}`);
    },
    [pathname, router]
  );

  const refreshSession = useCallback(async (): Promise<SanitizedUser | null> => {
    setIsLoading(true);
    try {
      const response = await apiFetch<SanitizedUser>("/api/v1/auth/me", {
        method: "GET",
      });
      const normalizedUser = extractSanitizedUser(response);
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
    const isCallbackRoute = pathname.startsWith("/auth/callback");

    setUnauthorizedHandler(() => {
      setUser(null);
      if (!isCallbackRoute && !canAccessRoute("GUEST", pathname)) {
        const safeTarget = sanitizeRedirectPath(pathname);
        router.replace(`/401?redirect=${encodeURIComponent(safeTarget)}`);
      }
    });

    if (isCallbackRoute) {
      Promise.resolve().then(() => {
        if (active) setIsLoading(false);
      });
      return () => {
        active = false;
        setUnauthorizedHandler(null);
      };
    }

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
        setUser(extractSanitizedUser(response));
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

  const loginWithGitHub = useCallback(
    (redirectPath?: string, rememberMe = true) => {
      if (typeof window !== "undefined") {
        const target = sanitizeRedirectPath(redirectPath);
        const query = new URLSearchParams({
          redirect: target,
          rememberMe: String(rememberMe),
        }).toString();
        // /api/v1/auth/github is a backend 302 OAuth redirect, not a Next.js route
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = `/api/v1/auth/github?${query}`;
      }
    },
    []
  );

  const loginWithGoogle = useCallback(
    (redirectPath?: string, rememberMe = true) => {
      if (typeof window !== "undefined") {
        const target = sanitizeRedirectPath(redirectPath);
        const query = new URLSearchParams({
          redirect: target,
          rememberMe: String(rememberMe),
        }).toString();
        // /api/v1/auth/google is a backend 302 OAuth redirect, not a Next.js route
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = `/api/v1/auth/google?${query}`;
      }
    },
    []
  );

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
    async (
      email: string,
      code: string,
      options?: { rememberMe?: boolean; displayName?: string }
    ): Promise<SanitizedUser> => {
      const rememberMe = options?.rememberMe ?? true;
      const response = await apiFetch<AuthTokensResponse>(
        "/api/v1/auth/email/verify-otp",
        {
          method: "POST",
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            code: code.trim().toUpperCase(),
            rememberMe,
            ...(options?.displayName?.trim()
              ? { displayName: options.displayName.trim() }
              : {}),
          }),
        }
      );
      setStoredTokens(
        {
          accessToken: response.data.accessToken,
          refreshToken: response.data.refreshToken,
        },
        rememberMe
      );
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
    async (
      tokens: AuthTokenPair,
      rememberMe = true
    ): Promise<SanitizedUser | null> => {
      setStoredTokens(tokens, rememberMe);
      setIsLoading(true);
      try {
        const response = await apiFetch<SanitizedUser>("/api/v1/auth/me", {
          method: "GET",
        });
        const normalizedUser = extractSanitizedUser(response);
        setUser(normalizedUser);
        return normalizedUser;
      } catch (error) {
        setUser(null);
        throw error;
      } finally {
        setIsLoading(false);
      }
    },
    []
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
      openAuthModal,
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
      openAuthModal,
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
