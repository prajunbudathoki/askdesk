"use client";

import { useCallback, useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/error-messages";
import { absoluteUrl, authHref } from "@/lib/auth/urls";

/** Seconds before a code or link can be resent. */
export const RESEND_COOLDOWN_SECONDS = 30;

/**
 * Neon's browser methods throw on non-2xx; some Better Auth paths may still
 * resolve `{ error }`. Normalise both to a thrown error.
 */
export async function unwrap<T>(promise: Promise<T>): Promise<T> {
  const result = await promise;
  if (
    result &&
    typeof result === "object" &&
    "error" in result &&
    (result as { error: unknown }).error
  ) {
    throw (result as { error: unknown }).error;
  }
  return result;
}

/** A countdown that blocks resends. `start()` restarts it. */
export function useCooldown(seconds: number, startActive = false) {
  const [remaining, setRemaining] = useState(startActive ? seconds : 0);
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);
  const start = useCallback(() => setRemaining(seconds), [seconds]);
  return { remaining, active: remaining > 0, start };
}

/** Error landing for Neon redirects (magic link, OAuth): it appends `?error=CODE`. */
function errorCallbackUrl(redirectTo: string) {
  return absoluteUrl(
    window.location.origin,
    authHref("/auth/sign-in", { redirectTo }),
  );
}

/** Starts Google OAuth. On success the browser leaves the page. */
export function useGoogleSignIn(redirectTo: string) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = useCallback(async () => {
    setPending(true);
    setError(null);
    try {
      const target = absoluteUrl(window.location.origin, redirectTo);
      await unwrap(
        authClient.signIn.social({
          provider: "google",
          callbackURL: target,
          newUserCallbackURL: target,
          errorCallbackURL: errorCallbackUrl(redirectTo),
        }),
      );
      // Keep `pending` on: the redirect to Google is under way.
    } catch (e) {
      setError(authErrorMessage(e));
      setPending(false);
    }
  }, [redirectTo]);
  const clearError = useCallback(() => setError(null), []);
  return { start, pending, error, clearError };
}

/** Emails a magic link. Lands on `redirectTo` (the proxy exchanges the verifier there). */
export async function requestMagicLink({
  email,
  name,
  redirectTo,
}: {
  email: string;
  name?: string;
  redirectTo: string;
}) {
  const target = absoluteUrl(window.location.origin, redirectTo);
  await unwrap(
    authClient.signIn.magicLink({
      email,
      ...(name ? { name } : {}),
      callbackURL: target,
      newUserCallbackURL: target,
      errorCallbackURL: errorCallbackUrl(redirectTo),
    }),
  );
}
