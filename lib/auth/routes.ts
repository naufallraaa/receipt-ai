const PROTECTED_PAGE_PREFIXES = [
  "/dashboard",
  "/scan",
  "/receipts",
  "/settings",
] as const;

const PROTECTED_API_PREFIXES = [
  "/api/receipts",
  "/api/stats",
  "/api/export",
  "/api/feedback",
  "/api/usage",
  "/api/account",
] as const;

const AUTH_PAGE_PATHS = ["/login", "/register"] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedPagePath(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some((prefix) =>
    matchesPrefix(pathname, prefix)
  );
}

export function isProtectedApiPath(pathname: string): boolean {
  return PROTECTED_API_PREFIXES.some((prefix) =>
    matchesPrefix(pathname, prefix)
  );
}

export function isAuthPagePath(pathname: string): boolean {
  return AUTH_PAGE_PATHS.some((path) => matchesPrefix(pathname, path));
}

/** Prevents open-redirect vulnerabilities by allowing only safe relative paths. */
export function sanitizeRedirectPath(
  nextPath: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!nextPath) {
    return fallback;
  }

  const trimmed = nextPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return fallback;
  }

  return trimmed;
}
