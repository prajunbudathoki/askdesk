/**
 * Keeps a `useActionState` form alive when its Server Action request rejects
 * (offline, server crash), instead of throwing into the nearest error boundary.
 *
 * Pure: no Next or Neon imports, safe to unit test.
 */

/** Digest prefixes Next uses for `redirect()`, `notFound()`, `forbidden()`, `unauthorized()`. */
const NEXT_CONTROL_FLOW_DIGESTS = ["NEXT_REDIRECT", "NEXT_HTTP_ERROR_FALLBACK"];

/** True for errors Next throws on purpose to navigate; they must never be swallowed. */
export function isNextControlFlowError(err: unknown): boolean {
  if (!err || typeof err !== "object" || !("digest" in err)) return false;
  const { digest } = err as { digest: unknown };
  return (
    typeof digest === "string" &&
    NEXT_CONTROL_FLOW_DIGESTS.some((prefix) => digest.startsWith(prefix))
  );
}

/** Wraps an action so a rejected request becomes an error state. Redirects still propagate. */
export function withActionFallback<State>(
  action: (prev: State, formData: FormData) => Promise<State>,
  onError: (err: unknown, prev: State, formData: FormData) => State,
): (prev: State, formData: FormData) => Promise<State> {
  return async (prev, formData) => {
    try {
      return await action(prev, formData);
    } catch (err) {
      if (isNextControlFlowError(err)) throw err;
      return onError(err, prev, formData);
    }
  };
}
