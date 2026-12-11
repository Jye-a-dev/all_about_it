import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PortalHomePage from "@/app/(portal)/page";
import { GoalNavigator } from "@/components/landing/goal-navigator";
import { CliQuickStart } from "@/components/portal/cli-quick-start";
import {
  GOAL_NAVIGATOR_COPY,
  LEARNING_JOURNEY_COPY,
  VALUE_PILLARS_COPY,
} from "@/constants/copy";

describe("Portal Landing Page (/)", () => {
  it("renders beginner-friendly sections without 7-layer architecture map or hardcoded ports", () => {
    const { container } = render(<PortalHomePage />);
    const textContent = container.textContent ?? "";

    expect(textContent).not.toContain("Sơ đồ Kiến trúc 7 Tầng Tương tác");
    expect(textContent).not.toContain("Edge Proxy");
    expect(textContent).not.toContain("edge_net");
    expect(textContent).not.toContain("data_net");
    expect(textContent).not.toContain("TRẠNG THÁI VẬN HÀNH THỰC TẾ");

    const forbiddenPorts = [
      "localhost:3000",
      ":5000",
      ":3000",
      ":80/443",
      ":5432",
      ":6379",
      ":7000",
      ":8000",
      ":9000",
    ];
    for (const port of forbiddenPorts) {
      expect(textContent).not.toContain(port);
    }

    const forbiddenWords = [
      "Quiz",
      "Checkpoint",
      "Mentor",
      "Lecturer",
      "Classroom",
      "InviteCode",
      "Collab",
    ];
    for (const word of forbiddenWords) {
      expect(textContent).not.toContain(word);
    }

    expect(
      screen.getByRole("heading", { name: GOAL_NAVIGATOR_COPY.heading })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: LEARNING_JOURNEY_COPY.heading })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: VALUE_PILLARS_COPY.heading })
    ).toBeInTheDocument();

    const skillTreeLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/programing_language");
    const calculatorLinks = screen
      .getAllByRole("link")
      .filter((link) =>
        (link.getAttribute("href") ?? "").startsWith("/calculator")
      );

    expect(skillTreeLinks.length).toBeGreaterThanOrEqual(2);
    expect(calculatorLinks.length).toBeGreaterThanOrEqual(2);
  });

  describe("GoalNavigator", () => {
    it("updates guidance panel and CTA href when clicking across all 4 goals", () => {
      render(<GoalNavigator />);

      const firstGoal = GOAL_NAVIGATOR_COPY.goals[0];
      expect(
        screen.getByRole("tabpanel", {
          name: (name) => name.includes(firstGoal.title),
        })
      ).toHaveTextContent(firstGoal.guidance);
      expect(
        screen.getByRole("link", { name: firstGoal.ctaLabel })
      ).toHaveAttribute("href", "/programing_language");

      for (const goal of GOAL_NAVIGATOR_COPY.goals.slice(1)) {
        fireEvent.click(
          screen.getByRole("tab", {
            name: (name) => name.includes(goal.title),
          })
        );
        const panel = screen.getByRole("tabpanel", {
          name: (name) => name.includes(goal.title),
        });
        expect(panel).toHaveTextContent(goal.guidance);
        expect(
          screen.getByRole("link", { name: goal.ctaLabel }).getAttribute("href")
        ).toMatch(/^\/calculator/);
      }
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
