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
 * here, the per-Visitor rate in the same transaction as the write. No
 * Assistant yet: new Conversations are handed off to Teammates.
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
      conversations: await listVisitorConversations(db, visitor.vid),
    };
  });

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
