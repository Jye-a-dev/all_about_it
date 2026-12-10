import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DevToolsGuard } from "./devtools-guard";

describe("DevToolsGuard", () => {
  const originalEnv = process.env.NEXT_PUBLIC_DEVTOOLS_GUARD;

  beforeEach(() => {
    vi.restoreAllMocks();
    document.documentElement.style.visibility = "";
    Object.defineProperty(window, "outerWidth", {
      configurable: true,
      value: 1280,
    });
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 1280,
    });
    Object.defineProperty(window, "outerHeight", {
      configurable: true,
      value: 800,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 800,
    });
  });

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.NEXT_PUBLIC_DEVTOOLS_GUARD;
    } else {
      process.env.NEXT_PUBLIC_DEVTOOLS_GUARD = originalEnv;
    }
    document.documentElement.style.visibility = "";
  });

  it("is disabled by default in test environment and renders children", () => {
    delete process.env.NEXT_PUBLIC_DEVTOOLS_GUARD;

    render(
      <DevToolsGuard>
        <div>App Content</div>
      </DevToolsGuard>
    );

    expect(screen.getByText("App Content")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "F12" });
    expect(screen.getByText("App Content")).toBeInTheDocument();
  });

  it("hides DOM and unmounts children when F12 is pressed with guard enabled", () => {
    process.env.NEXT_PUBLIC_DEVTOOLS_GUARD = "true";

    render(
      <DevToolsGuard>
        <div>Protected Content</div>
      </DevToolsGuard>
    );

    expect(screen.getByText("Protected Content")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "F12" });

    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
    expect(screen.getByTestId("devtools-guard-curtain")).toBeInTheDocument();
    expect(document.documentElement.style.visibility).toBe("hidden");
  });

  it("blocks contextmenu and detects Ctrl+Shift+I when enabled", () => {
    process.env.NEXT_PUBLIC_DEVTOOLS_GUARD = "true";

    render(
      <DevToolsGuard>
        <div>Protected Content</div>
      </DevToolsGuard>
    );

    const contextEvent = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(contextEvent);
    expect(contextEvent.defaultPrevented).toBe(true);

    fireEvent.keyDown(window, {
      key: "I",
      ctrlKey: true,
      shiftKey: true,
    });

    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
    expect(screen.getByTestId("devtools-guard-curtain")).toBeInTheDocument();
  });

  it("does NOT blank screen on window resize or DPI/split-screen dimension delta even when enabled", () => {
    process.env.NEXT_PUBLIC_DEVTOOLS_GUARD = "true";

    render(
      <DevToolsGuard>
        <div>Protected Content</div>
      </DevToolsGuard>
    );

    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 700,
    });
    fireEvent(window, new Event("resize"));

    expect(screen.getByText("Protected Content")).toBeInTheDocument();
    expect(screen.queryByTestId("devtools-guard-curtain")).not.toBeInTheDocument();
  });

  it("does NOT throw TypeError when synthetic keydown event has undefined key (Autofill/IME)", () => {
    process.env.NEXT_PUBLIC_DEVTOOLS_GUARD = "true";

    render(
      <DevToolsGuard>
        <input aria-label="email-input" />
      </DevToolsGuard>
    );

    const syntheticEvent = new Event("keydown", { bubbles: true, cancelable: true });
    expect(() => window.dispatchEvent(syntheticEvent)).not.toThrow();
    expect(screen.queryByTestId("devtools-guard-curtain")).not.toBeInTheDocument();
  });

  it("does NOT block basic editing shortcuts inside input elements", () => {
    process.env.NEXT_PUBLIC_DEVTOOLS_GUARD = "true";

    render(
      <DevToolsGuard>
        <input aria-label="email-input" />
      </DevToolsGuard>
    );

    const input = screen.getByLabelText("email-input");
    for (const init of [
      { key: "a", ctrlKey: true },
      { key: "c", ctrlKey: true },
      { key: "v", ctrlKey: true },
      { key: "x", ctrlKey: true },
      { key: "Backspace" },
      { key: "Enter" },
    ]) {
      const evt = new KeyboardEvent("keydown", {
        ...init,
        bubbles: true,
        cancelable: true,
      });
      input.dispatchEvent(evt);
      expect(evt.defaultPrevented).toBe(false);
    }
  });
});
