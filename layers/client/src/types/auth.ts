import type { Role } from "@/config/rbac.config";

export interface SanitizedUser {
  id: string;
  githubId: string | null;
  googleId?: string | null;
  username: string;
  email: string | null;
  avatarUrl: string | null;
  role: Role;
  createdAt: string;
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: string;
  user: SanitizedUser;
}

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface EmailOtpRequestResponse {
  sent: boolean;
  expiresInSeconds: number;
  cooldownSeconds: number;
  delivery?: "smtp" | "dev_console";
}
