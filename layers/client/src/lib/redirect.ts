const LOOP_REDIRECT_PATHS = [
  "/auth/callback",
  "/401",
  "/403",
  "/429",
  "/500",
] as const;

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) {
      return true;
    }
  }
  return false;
}

export function sanitizeRedirectPath(raw?: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    hasControlCharacters(trimmed)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return "/";
    }
    const isLoopPath = LOOP_REDIRECT_PATHS.some(
      (loopPath) =>
        parsed.pathname === loopPath ||
        parsed.pathname.startsWith(`${loopPath}/`)
    );
    if (isLoopPath) {
      return "/";
    }
    return trimmed;
  } catch {
    return "/";
  }
}
