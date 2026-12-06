import { cache } from "react";
import { auth } from "./server";

/** Current session or null. Reads cookies: call only inside <Suspense>. */
export const getSession = cache(async () => {
  const { data } = await auth.getSession();
  return data;
});

/** Organizations (Workspaces) the user belongs to. Authoritative, uncached upstream. */
export const getWorkspaces = cache(async () => {
  const { data } = await auth.organization.list();
  return data ?? [];
});
