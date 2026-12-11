import { after } from "next/server";
import { runAssistantTurn } from "@/lib/assistant/run-turn";
import {
  isOriginStillAllowed,
  listVisitorConversations,
  postVisitorMessage,
} from "@/lib/db/queries/widget-visitor";
import { withWorkspace } from "@/lib/db/with-workspace";
import {
  authenticateVisitor,
  error,
  json,
  readJson,
} from "@/lib/widget/runtime/http";
import { COPY, sendMessageSchema } from "@/lib/widget/runtime/messages";

/**
 * A Visitor message (TECH-STACK §8 Flow B). Limits first (PRD §6): length
 * here, the per-Visitor rate in the same transaction as the write. The
 * message is stored and returned right away; in AI answering, the Assistant's
 * turn runs after the response and the widget polls for its reply.
 */
export async function POST(request: Request) {
  const visitor = await authenticateVisitor(request);
  if (!visitor) return error(401, "unauthorized");

  const parsed = sendMessageSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    const message = parsed.error.issues.find(
      (i) => i.path[0] === "body",
    )?.message;
    return error(400, "invalid", message);
  }

  const result = await withWorkspace(visitor.wid, async (db) => {
    if (!(await isOriginStillAllowed(db, visitor.origin)))
      return { kind: "disabled" as const };
    const outcome = await postVisitorMessage(db, {
      visitorId: visitor.vid,
      body: parsed.data.body,
      conversationId: parsed.data.conversationId,
    });
    if (!outcome.ok) return { kind: outcome.reason };
    return {
      kind: "ok" as const,
      conversationId: outcome.conversationId,
      turn: outcome.assistantTurn
        ? {
            conversationId: outcome.conversationId,
            messageId: outcome.messageId,
          }
        : null,
      conversations: await listVisitorConversations(db, visitor.vid),
    };
  });

  if (result.kind === "ok" && result.turn) {
    const turn = {
      workspaceId: visitor.wid,
      conversationId: result.turn.conversationId,
      visitorMessageId: result.turn.messageId,
    };
    after(async () => {
      try {
        await runAssistantTurn(turn);
      } catch (cause) {
        // A database failure while recording the turn. Never log Visitor text.
        console.error("Assistant turn failed", {
          conversationId: turn.conversationId,
          error: cause instanceof Error ? cause.message : String(cause),
        });
      }
    });
  }

  switch (result.kind) {
    case "ok":
      return json({
        conversationId: result.conversationId,
        conversations: result.conversations,
      });
    case "disabled":
      return error(403, "disabled");
    case "rate_limited":
      return error(429, "rate_limited", COPY.slowDown);
    case "visitor_not_found":
      return error(401, "unauthorized");
    case "not_found":
      return error(404, "not_found");
  }
}
