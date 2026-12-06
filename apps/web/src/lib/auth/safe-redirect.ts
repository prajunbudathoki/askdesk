export const DEFAULT_AFTER_AUTH = "/dashboard";

/**
 * Returns `input` only when it is a same-origin absolute path ("/x?y=1");
 * otherwise `fallback`. Rejects protocol-relative ("//host"), backslash tricks,
 * control characters and full URLs, and never returns an auth-screen path.
 */
export function safeRedirectPath(
  input: string | string[] | null | undefined,
  fallback: string = DEFAULT_AFTER_AUTH,
): string {
  const value = Array.isArray(input) ? input[0] : input;
  if (!value || value.length > 2048) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control chars is the point
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const base = "http://placeholder.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    // Dot segments normalise away ("/.//evil.com" -> "//evil.com"): re-check.
    if (url.pathname.startsWith("//") || url.pathname.includes("\\")) {
      return fallback;
    }
    if (url.pathname === "/auth" || url.pathname.startsWith("/auth/")) {
      return fallback;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
