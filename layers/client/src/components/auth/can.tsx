"use client";

import type { ReactNode } from "react";
import type { Permission } from "@/config/rbac.config";
import { usePermission } from "@/hooks/use-permission";

export interface CanProps {
  permission: Permission;
  fallback?: ReactNode;
  children: ReactNode;
}

export function Can({ permission, fallback = null, children }: CanProps) {
  const { can, isLoading } = usePermission();

  if (isLoading) {
    return null;
  }

  if (!can(permission)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
