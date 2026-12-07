"use server";

import { revalidatePath } from "next/cache";
import { getTeammate } from "@/lib/auth/teammate";
import {
  closeConversation,
  type MutationOutcome,
  replyAsTeammate,
} from "@/lib/db/queries/conversation-mutations";
import { withWorkspace } from "@/lib/db/with-workspace";
import {
  ACTION_ERRORS,
  type ActionResult,
  conversationIdSchema,
  replyInputSchema,
} from "@/lib/inbox/reply";

function toResult(outcome: MutationOutcome): ActionResult {
  if (outcome.ok) return { ok: true };
  return {
    ok: false,
    error:
      outcome.reason === "closed"
        ? ACTION_ERRORS.closed
        : ACTION_ERRORS.notFound,
  };
}

/** List, thread and Overview all read these rows. */
function revalidateDashboard() {
  revalidatePath("/dashboard", "layout");
}

export async function replyAction(
  conversationId: string,
  body: string,
): Promise<ActionResult> {
  const parsed = replyInputSchema.safeParse({ conversationId, body });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? ACTION_ERRORS.failed,
    };
  }
  const teammate = await getTeammate();
  if (!teammate) return { ok: false, error: ACTION_ERRORS.signedOut };

  try {
    const outcome = await withWorkspace(teammate.workspaceId, (db) =>
      replyAsTeammate(db, {
        conversationId: parsed.data.conversationId,
        teammate: { id: teammate.id, name: teammate.name },
        body: parsed.data.body,
      }),
    );
    if (outcome.ok) revalidateDashboard();
    return toResult(outcome);
  } catch (err) {
    console.error("replyAction failed", err);
    return { ok: false, error: ACTION_ERRORS.failed };
  }
}

export async function closeAction(
  conversationId: string,
): Promise<ActionResult> {
  const parsed = conversationIdSchema.safeParse(conversationId);
  if (!parsed.success) return { ok: false, error: ACTION_ERRORS.notFound };
  const teammate = await getTeammate();
  if (!teammate) return { ok: false, error: ACTION_ERRORS.signedOut };

  try {
    const outcome = await withWorkspace(teammate.workspaceId, (db) =>
      closeConversation(db, {
        conversationId: parsed.data,
        teammate: { id: teammate.id, name: teammate.name },
      }),
    );
    // Closing an already-Closed Conversation is a no-op success; refresh
    // anyway so a stale view catches up.
    if (outcome.ok || outcome.reason === "closed") {
      revalidateDashboard();
      return { ok: true };
    }
    return toResult(outcome);
  } catch (err) {
    console.error("closeAction failed", err);
    return { ok: false, error: ACTION_ERRORS.failed };
  }
}
