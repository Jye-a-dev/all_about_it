import { describe, expect, it } from "vitest";
import {
  canAccessRoute,
  hasMinRole,
  hasPermission,
  normalizeRole,
  ROLES,
} from "./rbac.config";

describe("rbac.config", () => {
  describe("hasMinRole", () => {
    it("enforces GUEST < MEMBER < CONTRIBUTOR < ADMIN hierarchy", () => {
      expect(hasMinRole("GUEST", "GUEST")).toBe(true);
      expect(hasMinRole("GUEST", "MEMBER")).toBe(false);
      expect(hasMinRole("MEMBER", "GUEST")).toBe(true);
      expect(hasMinRole("MEMBER", "MEMBER")).toBe(true);
      expect(hasMinRole("MEMBER", "CONTRIBUTOR")).toBe(false);
      expect(hasMinRole("CONTRIBUTOR", "MEMBER")).toBe(true);
      expect(hasMinRole("CONTRIBUTOR", "ADMIN")).toBe(false);
      for (const required of ROLES) {
        expect(hasMinRole("ADMIN", required)).toBe(true);
      }
    });
  });

  describe("hasPermission", () => {
    it("grants only public read/calculator permissions to GUEST", () => {
      expect(hasPermission("GUEST", "portal:read")).toBe(true);
      expect(hasPermission("GUEST", "skills:read")).toBe(true);
      expect(hasPermission("GUEST", "calculator:use")).toBe(true);
      expect(hasPermission("GUEST", "skills:progress")).toBe(false);
      expect(hasPermission("GUEST", "presets:manage")).toBe(false);
      expect(hasPermission("GUEST", "ai:ask")).toBe(false);
      expect(hasPermission("GUEST", "export:run")).toBe(false);
      expect(hasPermission("GUEST", "contrib:submit")).toBe(false);
      expect(hasPermission("GUEST", "admin:access")).toBe(false);
    });

    it("grants skills:progress, preset, ai, and export permissions to MEMBER", () => {
      expect(hasPermission("MEMBER", "portal:read")).toBe(true);
      expect(hasPermission("MEMBER", "skills:progress")).toBe(true);
      expect(hasPermission("MEMBER", "presets:manage")).toBe(true);
      expect(hasPermission("MEMBER", "ai:ask")).toBe(true);
      expect(hasPermission("MEMBER", "export:run")).toBe(true);
      expect(hasPermission("MEMBER", "contrib:submit")).toBe(false);
      expect(hasPermission("MEMBER", "admin:access")).toBe(false);
    });

    it("grants contrib:submit to CONTRIBUTOR without admin permissions", () => {
      expect(hasPermission("CONTRIBUTOR", "presets:manage")).toBe(true);
      expect(hasPermission("CONTRIBUTOR", "contrib:submit")).toBe(true);
      expect(hasPermission("CONTRIBUTOR", "admin:access")).toBe(false);
      expect(hasPermission("CONTRIBUTOR", "admin:sync")).toBe(false);
    });

    it("grants all permissions to ADMIN", () => {
      expect(hasPermission("ADMIN", "portal:read")).toBe(true);
      expect(hasPermission("ADMIN", "skills:progress")).toBe(true);
      expect(hasPermission("ADMIN", "presets:manage")).toBe(true);
      expect(hasPermission("ADMIN", "contrib:submit")).toBe(true);
      expect(hasPermission("ADMIN", "admin:access")).toBe(true);
      expect(hasPermission("ADMIN", "admin:sync")).toBe(true);
      expect(hasPermission("ADMIN", "sync:read")).toBe(true);
      expect(hasPermission("ADMIN", "stacks:approve")).toBe(true);
      expect(hasPermission("ADMIN", "users:role")).toBe(true);
    });
  });

  describe("canAccessRoute", () => {
    it("allows GUEST on public and error routes and blocks /presets and /admin*", () => {
      expect(canAccessRoute("GUEST", "/")).toBe(true);
      expect(canAccessRoute("GUEST", "/learn/skill-tree")).toBe(true);
      expect(canAccessRoute("GUEST", "/calculator")).toBe(true);
      expect(canAccessRoute("GUEST", "/auth/callback")).toBe(true);
      expect(canAccessRoute("GUEST", "/401")).toBe(true);
      expect(canAccessRoute("GUEST", "/403")).toBe(true);
      expect(canAccessRoute("GUEST", "/429")).toBe(true);
      expect(canAccessRoute("GUEST", "/presets")).toBe(false);
      expect(canAccessRoute("GUEST", "/admin")).toBe(false);
      expect(canAccessRoute("GUEST", "/admin/stacks")).toBe(false);
      expect(canAccessRoute("GUEST", "/admin/sync-logs")).toBe(false);
      expect(canAccessRoute("GUEST", "/admin/users")).toBe(false);
    });

    it("allows MEMBER and CONTRIBUTOR on /presets but blocks /admin*", () => {
      for (const role of ["MEMBER", "CONTRIBUTOR"] as const) {
        expect(canAccessRoute(role, "/")).toBe(true);
        expect(canAccessRoute(role, "/presets")).toBe(true);
        expect(canAccessRoute(role, "/admin")).toBe(false);
        expect(canAccessRoute(role, "/admin/sync-logs")).toBe(false);
      }
    });

    it("allows ADMIN on all routes including /admin/*", () => {
      expect(canAccessRoute("ADMIN", "/")).toBe(true);
      expect(canAccessRoute("ADMIN", "/presets")).toBe(true);
      expect(canAccessRoute("ADMIN", "/admin")).toBe(true);
      expect(canAccessRoute("ADMIN", "/admin/stacks")).toBe(true);
      expect(canAccessRoute("ADMIN", "/admin/sync-logs")).toBe(true);
      expect(canAccessRoute("ADMIN", "/admin/users")).toBe(true);
    });
  });

  describe("normalizeRole", () => {
    it("defaults invalid or missing roles to GUEST", () => {
      expect(normalizeRole(undefined)).toBe("GUEST");
      expect(normalizeRole(null)).toBe("GUEST");
      expect(normalizeRole("invalid")).toBe("GUEST");
      expect(normalizeRole("member")).toBe("MEMBER");
      expect(normalizeRole("ADMIN")).toBe("ADMIN");
    });
  });
});
