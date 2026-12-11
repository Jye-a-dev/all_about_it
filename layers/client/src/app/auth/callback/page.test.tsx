import { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuthCallbackPage from "./page";

const replaceMock = vi.fn();
const setSessionFromTokensMock = vi.fn();
const openAuthModalMock = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
  useSearchParams: () => mockSearchParams,
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({
    setSessionFromTokens: setSessionFromTokensMock,
    openAuthModal: openAuthModalMock,
  }),
}));

describe("AuthCallbackPage (SCR-11)", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    setSessionFromTokensMock.mockReset();
    openAuthModalMock.mockReset();
    mockSearchParams = new URLSearchParams();
    window.history.replaceState(null, "", "/auth/callback");
  });

  it("reads tokens from URL hash fragment, clears address bar, and redirects to target", async () => {
    setSessionFromTokensMock.mockResolvedValue({
      id: "u-1",
      username: "member_1",
      role: "MEMBER",
    });
    const replaceStateSpy = vi.spyOn(window.history, "replaceState");

    window.history.replaceState(
      null,
      "",
      "/auth/callback#accessToken=at-123&refreshToken=rt-456&redirect=%2Fuser%2Fpresets"
    );

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(setSessionFromTokensMock).toHaveBeenCalledWith(
        {
          accessToken: "at-123",
          refreshToken: "rt-456",
        },
        true
      );
      expect(replaceStateSpy).toHaveBeenCalledWith(null, "", "/auth/callback");
      expect(replaceMock).toHaveBeenCalledWith("/user/presets");
    });
    replaceStateSpy.mockRestore();
  });

  it("reads tokens from query fallback and sanitizes open redirect to /", async () => {
    setSessionFromTokensMock.mockResolvedValue({
      id: "u-1",
      username: "member_1",
      role: "MEMBER",
    });
    mockSearchParams = new URLSearchParams({
      accessToken: "at-query",
      refreshToken: "rt-query",
      redirect: "https://evil.com",
    });

    render(<AuthCallbackPage />);

    await waitFor(() => {
      expect(setSessionFromTokensMock).toHaveBeenCalledWith(
        {
          accessToken: "at-query",
          refreshToken: "rt-query",
        },
        true
      );
    });
    expect(replaceMock).toHaveBeenCalledWith("/user");
  });

  it("renders MinimalShell error state with retry and home actions when provider returns access_denied", async () => {
    mockSearchParams = new URLSearchParams({
      error: "access_denied",
      provider: "github",
      redirect: "/user/presets",
    });

    render(<AuthCallbackPage />);

    expect(
      await screen.findByText("Bạn đã hủy phiên đăng nhập.")
    ).toBeInTheDocument();

    const retryButton = screen.getByRole("button", {
      name: /Thử đăng nhập lại/i,
    });
    expect(retryButton.closest("a")).toHaveAttribute(
      "href",
      "/login?redirect=%2Fuser%2Fpresets"
    );

    expect(
      screen.getByRole("link", { name: "Về trang chủ (/)" })
    ).toHaveAttribute("href", "/");
  });

  it("renders invalid_state error message when OAuth state expired", async () => {
    mockSearchParams = new URLSearchParams({
      error: "invalid_state",
      provider: "google",
    });

    render(<AuthCallbackPage />);

    expect(
      await screen.findByText("Phiên xác thực đã hết hạn, vui lòng thử lại.")
    ).toBeInTheDocument();
  });

  it("processes hash tokens only once under React StrictMode and redirects to /user/presets", async () => {
    setSessionFromTokensMock.mockResolvedValue({
      id: "u-1",
      username: "member_1",
      role: "MEMBER",
    });
    const replaceStateSpy = vi.spyOn(window.history, "replaceState");

    window.history.replaceState(
      null,
      "",
      "/auth/callback#accessToken=strict-at&refreshToken=strict-rt&redirect=%2Fuser%2Fpresets"
    );

    render(
      <StrictMode>
        <AuthCallbackPage />
      </StrictMode>
    );

    await waitFor(() => {
      expect(setSessionFromTokensMock).toHaveBeenCalledTimes(1);
      expect(setSessionFromTokensMock).toHaveBeenCalledWith(
        {
          accessToken: "strict-at",
          refreshToken: "strict-rt",
        },
        true
      );
      expect(replaceStateSpy).toHaveBeenCalledWith(null, "", "/auth/callback");
      expect(replaceMock).toHaveBeenCalledWith("/user/presets");
    });
    replaceStateSpy.mockRestore();
  });

  it("displays the actual error message when setSessionFromTokens fails", async () => {
    setSessionFromTokensMock.mockRejectedValue(
      new Error("Invalid or expired access token")
    );

    window.history.replaceState(
      null,
      "",
      "/auth/callback#accessToken=bad-at&refreshToken=bad-rt&redirect=%2Fpresets"
    );

    render(<AuthCallbackPage />);

    expect(
      await screen.findByText("Invalid or expired access token")
    ).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
