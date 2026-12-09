"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  getTeammate,
  getTeammateRole,
  type Teammate,
} from "@/lib/auth/teammate";
import {
  addAllowedDomain,
  removeAllowedDomain,
} from "@/lib/db/queries/allowed-domains";
import { withWorkspace } from "@/lib/db/with-workspace";
import { ALLOWED_DOMAINS_MAX, domainInputSchema } from "@/lib/settings/domains";

export type DomainActionResult = { ok: true } | { ok: false; error: string };

const OWNER_ONLY = "Only the Owner can change Allowed domains.";
const FAILED = "Couldn't save. Try again.";

/** Signed-in Owner of their Workspace, or an error to show. */
async function requireOwner(): Promise<
  { ok: true; teammate: Teammate } | { ok: false; error: string }
> {
  const teammate = await getTeammate();
  if (!teammate) {
    return { ok: false, error: "Your session ended. Sign in again." };
  }
  if ((await getTeammateRole(teammate.workspaceId)) !== "owner") {
    return { ok: false, error: OWNER_ONLY };
  }
  return { ok: true, teammate };
}

export async function addDomainAction(
  input: string,
): Promise<DomainActionResult> {
  const parsed = domainInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? FAILED };
  }
  const owner = await requireOwner();
  if (!owner.ok) return owner;
  const { workspaceId } = owner.teammate;
  try {
    const outcome = await withWorkspace(workspaceId, (db) =>
      addAllowedDomain(db, workspaceId, parsed.data, ALLOWED_DOMAINS_MAX),
    );
    if (outcome === "duplicate") {
      return { ok: false, error: `${parsed.data} is already on the list.` };
    }
    if (outcome === "limit") {
      return {
        ok: false,
        error: `You can add up to ${ALLOWED_DOMAINS_MAX} domains.`,
      };
    }
  } catch (err) {
    console.error("[settings] addDomain failed", err);
    return { ok: false, error: FAILED };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function removeDomainAction(
  id: string,
): Promise<DomainActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: true };
  const owner = await requireOwner();
  if (!owner.ok) return owner;
  try {
    await withWorkspace(owner.teammate.workspaceId, (db) =>
      removeAllowedDomain(db, id),
    );
  } catch (err) {
    console.error("[settings] removeDomain failed", err);
    return { ok: false, error: FAILED };
  }
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}
