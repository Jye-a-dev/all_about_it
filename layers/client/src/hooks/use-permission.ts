"use client";

import { useCallback } from "react";
import {
  canAccessRoute,
  hasMinRole,
  hasPermission,
  type Permission,
  type Role,
} from "@/config/rbac.config";
import { useAuth } from "@/providers/auth-provider";

export function usePermission() {
  const { role, isAuthenticated, isLoading } = useAuth();

  const can = useCallback(
    (permission: Permission) => hasPermission(role, permission),
    [role]
  );

  const hasRole = useCallback(
    (minRole: Role) => hasMinRole(role, minRole),
    [role]
  );

  const canVisit = useCallback(
    (pathname: string) => canAccessRoute(role, pathname),
    [role]
  );

  return {
    role,
    isAuthenticated,
    isLoading,
    can,
    hasRole,
    canVisit,
  };
}
