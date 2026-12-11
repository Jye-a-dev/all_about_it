import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BrandLogo } from "@/components/ui/brand-logo";

describe("BrandLogo", () => {
  it("renders full variant with explicit image dimensions and wordmark link", () => {
    render(<BrandLogo variant="full" size="md" priority />);

    const link = screen.getByRole("link", { name: /AllAboutIT/i });
    expect(link).toHaveAttribute("href", "/");

    const img = screen.getByAltText("AllAboutIT");
    expect(img).toHaveAttribute("src", expect.stringContaining("AllAboutIT-Logo.png"));
    expect(img).toHaveAttribute("width", "52");
    expect(img).toHaveAttribute("height", "29");
    expect(screen.getByText("AllAboutIT")).toBeInTheDocument();
  });

  it("renders icon variant without wordmark text by default", () => {
    render(<BrandLogo variant="icon" size="sm" />);

    const img = screen.getByAltText("AllAboutIT");
    expect(img).toHaveAttribute("width", "44");
    expect(img).toHaveAttribute("height", "25");
    expect(screen.queryByText("AllAboutIT")).not.toBeInTheDocument();
  });

  it("renders admin variant with Admin badge and custom href", () => {
    render(<BrandLogo variant="admin" size="sm" href="/admin" />);

    const link = screen.getByRole("link", { name: /AllAboutIT/i });
    expect(link).toHaveAttribute("href", "/admin");
    expect(screen.getByText("Admin")).toBeInTheDocument();
  });
});
