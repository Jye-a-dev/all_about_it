import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ArchitectureMap } from "./architecture-map";
import { CliQuickStart } from "./cli-quick-start";

const fetchSystemHealthMock = vi.fn();
const fetchActiveRegistryMock = vi.fn();

vi.mock("@/lib/portal-api", () => ({
  fetchSystemHealth: () => fetchSystemHealthMock(),
  fetchActiveRegistry: () => fetchActiveRegistryMock(),
}));

describe("SCR-01 Portal Components", () => {
  beforeEach(() => {
    fetchSystemHealthMock.mockReset();
    fetchActiveRegistryMock.mockReset();
  });

  describe("ArchitectureMap", () => {
    it("renders all 7 layers, reserved ports, and updates detail panel on click", async () => {
      fetchSystemHealthMock.mockResolvedValue({
        status: "ok",
        uptime: 42,
        environment: "development",
        timestamp: "2026-12-09T00:00:00.000Z",
        services: { database: "up", redis: "up" },
      });
      fetchActiveRegistryMock.mockResolvedValue({
        versionHash: "hash-1",
        syncedAt: "2026-12-09T00:00:00.000Z",
        combinations: [{ slug: "combo-1" }, { slug: "combo-2" }],
        notes: { colors: [], terms: [] },
        tutorial: [],
        calculator: [],
      });

      render(<ArchitectureMap />);

      // Verify all 7 layers are rendered
      expect(screen.getByText("Edge Proxy")).toBeInTheDocument();
      expect(screen.getByText("Web Portal")).toBeInTheDocument();
      expect(screen.getByText("Core API")).toBeInTheDocument();
      expect(screen.getByText("AI Copilot")).toBeInTheDocument();
      expect(screen.getByText("PostgreSQL")).toBeInTheDocument();
      expect(screen.getByText("Redis Cache")).toBeInTheDocument();
      expect(screen.getByText("CLI & Sync")).toBeInTheDocument();

      // Verify reserved v_0.1.0+ ports
      expect(screen.getByText(":7000")).toBeInTheDocument();
      expect(screen.getByText(":8000")).toBeInTheDocument();
      expect(screen.getByText(":9000")).toBeInTheDocument();

      // Wait for live telemetry
      await waitFor(() => {
        expect(screen.getByText("2 tổ hợp")).toBeInTheDocument();
      });
      expect(screen.getByText("up / up")).toBeInTheDocument();

      // Click Layer 5 — PostgreSQL
      fireEvent.click(screen.getByRole("tab", { name: /PostgreSQL/i }));
      expect(
        screen.getByRole("heading", { name: /Layer 5 — PostgreSQL \+ pgvector/i })
      ).toBeInTheDocument();
      expect(
        screen.getByText(/PostgreSQL 16 \+ pgvector/i)
      ).toBeInTheDocument();
    });

    it("shows error alert with retry button and recovers when retried", async () => {
      fetchSystemHealthMock
        .mockRejectedValueOnce(new Error("Core API unavailable"))
        .mockResolvedValueOnce({
          status: "ok",
          uptime: 10,
          environment: "development",
          timestamp: "2026-12-09T00:00:00.000Z",
          services: { database: "up", redis: "up" },
        });
      fetchActiveRegistryMock
        .mockRejectedValueOnce(new Error("Registry unavailable"))
        .mockResolvedValueOnce({
          versionHash: null,
          syncedAt: null,
          combinations: [],
          notes: { colors: [], terms: [] },
          tutorial: [],
          calculator: [],
        });

      render(<ArchitectureMap />);

      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
      });
      expect(screen.getByText("Core API unavailable")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Thử lại/i }));

      await waitFor(() => {
        expect(screen.getByText("Chưa đồng bộ (0)")).toBeInTheDocument();
      });
    });
  });

  describe("CliQuickStart", () => {
    it("copies CLI command and shows Copied! feedback", async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: writeTextMock },
      });

      render(<CliQuickStart />);

      fireEvent.click(
        screen.getByRole("button", { name: /Copy npx allaboutit init/i })
      );

      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith("npx allaboutit init");
      });
      expect(screen.getByText("Copied!")).toBeInTheDocument();
    });
  });
});
