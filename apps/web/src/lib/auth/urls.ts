import { DEFAULT_AFTER_AUTH } from "./safe-redirect";

export type AuthScreen =
  | "/auth/sign-in"
  | "/auth/sign-up"
  | "/auth/verify-email"
  | "/auth/forgot-password"
  | "/auth/reset-password"
  | "/auth/magic-link";

/**
 * Builds an auth-screen href. Empty params are dropped, and `redirectTo` is
 * dropped when it is the default, to keep URLs short. Callers pass an
 * already-sanitized `redirectTo` (see `safeRedirectPath`).
 */
export function authHref(
  screen: AuthScreen,
  params: Record<string, string | null | undefined> = {},
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (!value) continue;
    if (key === "redirectTo" && value === DEFAULT_AFTER_AUTH) continue;
    search.set(key, value);
  }
  const query = search.toString();
  return query ? `${screen}?${query}` : screen;
}

/** Absolute URL on `origin`, as Neon requires for callback URLs. */
export function absoluteUrl(origin: string, path: string): string {
  return new URL(path, origin).toString();
}
