export const ROLES = ["GUEST", "MEMBER", "CONTRIBUTOR", "ADMIN"] as const;

export type Role = (typeof ROLES)[number];

export const RoleHierarchy: Record<Role, number> = {
  GUEST: 0,
  MEMBER: 1,
  CONTRIBUTOR: 2,
  ADMIN: 3,
};

export const PERMISSIONS = [
  "portal:read",
  "skills:read",
  "calculator:use",
  "skills:progress",
  "presets:manage",
  "ai:ask",
  "export:run",
  "contrib:submit",
  "admin:access",
  "admin:sync",
  "sync:read",
  "stacks:approve",
  "users:role",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const GUEST_PERMISSIONS: readonly Permission[] = [
  "portal:read",
  "skills:read",
  "calculator:use",
];

const MEMBER_PERMISSIONS: readonly Permission[] = [
  ...GUEST_PERMISSIONS,
  "skills:progress",
  "presets:manage",
  "ai:ask",
  "export:run",
];

const CONTRIBUTOR_PERMISSIONS: readonly Permission[] = [
  ...MEMBER_PERMISSIONS,
  "contrib:submit",
];

const ADMIN_PERMISSIONS: readonly Permission[] = [
  ...CONTRIBUTOR_PERMISSIONS,
  "admin:access",
  "admin:sync",
  "sync:read",
  "stacks:approve",
  "users:role",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  GUEST: GUEST_PERMISSIONS,
  MEMBER: MEMBER_PERMISSIONS,
  CONTRIBUTOR: CONTRIBUTOR_PERMISSIONS,
  ADMIN: ADMIN_PERMISSIONS,
};

export interface RouteRule {
  path: string;
  minRole: Role;
  exact?: boolean;
}

export const ROUTE_RULES: readonly RouteRule[] = [
  // Group 1: Public Portal (GUEST, SHELL-01)
  { path: "/", minRole: "GUEST", exact: true },
  { path: "/programing_language", minRole: "GUEST" },
  { path: "/framework", minRole: "GUEST" },
  { path: "/calculator", minRole: "GUEST" },
  // Group 2: Protected Workspace (/user/*, SHELL-01 + GUARD-01)
  { path: "/user", minRole: "MEMBER", exact: true },
  { path: "/user/presets", minRole: "MEMBER" },
  { path: "/user/settings", minRole: "MEMBER" },
  { path: "/user/ai-copilot", minRole: "MEMBER" },
  { path: "/user/contribute", minRole: "CONTRIBUTOR" },
  // Group 3: Admin Governance (/admin/*, SHELL-02 + GUARD-01)
  { path: "/admin", minRole: "ADMIN", exact: true },
  { path: "/admin/stacks", minRole: "ADMIN" },
  { path: "/admin/programming_language", minRole: "ADMIN" },
  { path: "/admin/programing_language", minRole: "ADMIN" },
  { path: "/admin/sync-logs", minRole: "ADMIN" },
  { path: "/admin/logs", minRole: "ADMIN" },
  { path: "/admin/users", minRole: "ADMIN" },
  // Group 4: System & Error (SHELL-03)
  { path: "/login", minRole: "GUEST" },
  { path: "/register", minRole: "GUEST" },
  { path: "/auth/callback", minRole: "GUEST" },
  { path: "/401", minRole: "GUEST" },
  { path: "/403", minRole: "GUEST" },
  { path: "/429", minRole: "GUEST" },
];

export interface NavItem {
  label: string;
  href: string;
  minRole: Role;
  badge?: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Tổng quan", href: "/", minRole: "GUEST" },
  {
    label: "Ngôn ngữ lập trình",
    href: "/programing_language",
    minRole: "GUEST",
  },
  { label: "Framework", href: "/framework", minRole: "GUEST" },
  { label: "Gợi ý công nghệ", href: "/calculator", minRole: "GUEST" },
  { label: "Không gian của tôi", href: "/user", minRole: "MEMBER" },
];

export function normalizeRole(role?: string | null): Role {
  if (!role) return "GUEST";
  const upper = role.toUpperCase();
  return (ROLES as readonly string[]).includes(upper)
    ? (upper as Role)
    : "GUEST";
}

export function hasMinRole(currentRole: Role, requiredRole: Role): boolean {
  return RoleHierarchy[currentRole] >= RoleHierarchy[requiredRole];
}

export function hasPermission(
  currentRole: Role,
  permission: Permission
): boolean {
  return ROLE_PERMISSIONS[normalizeRole(currentRole)].includes(permission);
}

function normalizePathname(pathname: string): string {
  const clean = pathname.split("?")[0]?.split("#")[0] || "/";
  if (clean.length > 1 && clean.endsWith("/")) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function getRouteRule(pathname: string): RouteRule | undefined {
  const normalized = normalizePathname(pathname);
  const matches = ROUTE_RULES.filter((rule) => {
    if (rule.exact) {
      return normalized === rule.path;
    }
    return normalized === rule.path || normalized.startsWith(`${rule.path}/`);
  });

  if (matches.length === 0) return undefined;
  return matches.sort((a, b) => b.path.length - a.path.length)[0];
}

export function canAccessRoute(currentRole: Role, pathname: string): boolean {
  const rule = getRouteRule(pathname);
  if (!rule) return true;
  return hasMinRole(currentRole, rule.minRole);
}
