import { auth } from "./server";

/**
 * Typed view of Neon Auth's organization (Workspace) endpoints.
 *
 * `@neon/auth` 0.8.2 types `auth.organization` as `unknown` and drops the
 * organization plugin's `activeOrganizationId` from the session type, so this
 * narrows them to the parts Ask Desk uses. Shapes follow the server proxy:
 * POST args are sent as the JSON body; failures resolve to `{ data: null,
 * error }` with a normalized (often generic) `code`, so branch on
 * `status`/`message`.
 */
export type AuthApiError = {
  message: string;
  status: number;
  statusText?: string;
  code?: string;
};

type AuthResult<T> = Promise<
  { data: T; error: null } | { data: null; error: AuthApiError }
>;

export type Organization = {
  id: string;
  name: string;
  slug: string;
  logo?: string | null;
  createdAt: string | Date;
  metadata?: unknown;
};

type OrganizationApi = {
  list(): AuthResult<Organization[]>;
  create(body: { name: string; slug: string }): AuthResult<Organization>;
  setActive(body: { organizationId: string | null }): AuthResult<unknown>;
  /**
   * The signed-in user's role in `organizationId`. Needs no active
   * organization (a fresh sign-in has none until something sets it).
   */
  getActiveMemberRole(args: {
    query: { organizationId: string };
  }): AuthResult<{ role: string } | null>;
};

export const organizations = auth.organization as OrganizationApi;

/** The session's active organization (Workspace) id, if any. */
export function activeOrganizationId(session: unknown): string | null {
  if (!session || typeof session !== "object") return null;
  const id = (session as { activeOrganizationId?: unknown })
    .activeOrganizationId;
  return typeof id === "string" && id ? id : null;
}
