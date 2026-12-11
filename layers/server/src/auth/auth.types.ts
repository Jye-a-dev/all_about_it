import type { Role } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  githubId: string | null;
  username: string;
  role: Role;
  jti: string;
  type: 'access' | 'refresh';
  rememberMe?: boolean;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
  githubId: string | null;
  username: string;
  email?: string | null;
  role: Role;
  jti: string;
  exp: number;
}

export interface SanitizedUser {
  id: string;
  githubId: string | null;
  googleId?: string | null;
  username: string;
  email: string | null;
  avatarUrl: string | null;
  role: Role;
  createdAt: Date;
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: SanitizedUser;
}

export interface GitHubDeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}
