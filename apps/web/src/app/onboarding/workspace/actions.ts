"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { organizations } from "@/lib/auth/organizations";
import { auth } from "@/lib/auth/server";
import { withWorkspace } from "@/lib/db/with-workspace";
import { ensureWorkspaceRow } from "@/lib/db/workspaces";
import {
  classifyCreateWorkspaceError,
  workspaceNameSchema,
  workspaceSlug,
} from "@/lib/onboarding/schema";

export type CreateWorkspaceState = {
  error?: string;
  name?: string;
};

const SIGN_IN = `/auth/sign-in?redirectTo=${encodeURIComponent("/onboarding/workspace")}`;
const GENERIC_ERROR = "Couldn't create your Workspace. Please try again.";
const RATE_LIMITED = "Too many attempts, try again shortly.";

function randomSuffix() {
  // 6 base-36 chars ≈ 31 bits: plenty to avoid slug collisions in practice.
  return BigInt(`0x${randomBytes(4).toString("hex")}`)
    .toString(36)
    .padStart(6, "0")
    .slice(-6);
}

async function createOrganization(name: string) {
  try {
    return await organizations.create({
      name,
      slug: workspaceSlug(name, randomSuffix()),
    });
  } catch (err) {
    console.error("[onboarding] organization.create threw", err);
    return { data: null, error: { status: 500, message: "threw" } };
  }
}

export async function createWorkspace(
  _prev: CreateWorkspaceState,
  formData: FormData,
): Promise<CreateWorkspaceState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect(SIGN_IN);

  const raw = formData.get("name");
  const parsed = workspaceNameSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? GENERIC_ERROR,
      name: typeof raw === "string" ? raw : "",
    };
  }
  const name = parsed.data;

  // One Workspace per Teammate (ADR 0003): never create a second one.
  const existing = await organizations.list();
  if (existing.error) {
    console.error("[onboarding] organization.list failed", existing.error);
    return {
      error: existing.error.status === 429 ? RATE_LIMITED : GENERIC_ERROR,
      name,
    };
  }
  if ((existing.data ?? []).length > 0) redirect("/dashboard");

  let result = await createOrganization(name);
  if (
    result.error &&
    classifyCreateWorkspaceError(result.error) === "slug-taken"
  ) {
    result = await createOrganization(name);
  }

  if (result.error || !result.data) {
    const failure = result.error
      ? classifyCreateWorkspaceError(result.error)
      : "unknown";
    if (failure === "already-has-workspace") redirect("/dashboard");
    console.error("[onboarding] organization.create failed", result.error);
    return {
      error: failure === "rate-limited" ? RATE_LIMITED : GENERIC_ERROR,
      name,
    };
  }

  try {
    const { id, name: created } = result.data;
    await withWorkspace(id, (db) => ensureWorkspaceRow(db, id, created));
  } catch (err) {
    // Not fatal: the Overview creates the row on first load.
    console.error("[onboarding] workspaces insert failed", err);
  }

  // create() doesn't refresh the signed session_data cookie; setActive does,
  // so the dashboard sees the new active Workspace immediately.
  const active = await organizations.setActive({
    organizationId: result.data.id,
  });
  if (active.error) {
    // Not fatal: the dashboard falls back to the first listed Workspace.
    console.error("[onboarding] organization.setActive failed", active.error);
  }

  redirect("/dashboard");
}
