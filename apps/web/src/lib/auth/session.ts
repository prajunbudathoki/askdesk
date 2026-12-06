import { cache } from "react";
import { organizations } from "./organizations";
import { auth } from "./server";

/**
 * Current session or null. Reads cookies: call only inside <Suspense>.
 * A failed lookup counts as signed out: in a Server Component the SDK can
 * throw when upstream asks it to refresh or clear the session cookie.
 */
export const getSession = cache(async () => {
  try {
    const { data } = await auth.getSession();
    return data;
  } catch {
    return null;
  }
});

/**
 * Workspaces (Neon Auth organizations) the Teammate belongs to. Authoritative,
 * uncached upstream. Throws on failure so an outage is never mistaken for
 * "no Workspace" (which would send an existing Owner to onboarding).
 */
export const getWorkspaces = cache(async () => {
  const { data, error } = await organizations.list();
  if (error) throw new Error(`Could not load Workspaces (${error.status})`);
  return data;
});
