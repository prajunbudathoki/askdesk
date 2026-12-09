import {
  isOriginStillAllowed,
  listVisitorConversations,
} from "@/lib/db/queries/widget-visitor";
import { withWorkspace } from "@/lib/db/with-workspace";
import { authenticateVisitor, error, json } from "@/lib/widget/runtime/http";

/** The Visitor's own Conversations, newest first (TECH-STACK §8). */
export async function GET(request: Request) {
  const visitor = await authenticateVisitor(request);
  if (!visitor) return error(401, "unauthorized");

  const conversations = await withWorkspace(visitor.wid, async (db) =>
    (await isOriginStillAllowed(db, visitor.origin))
      ? listVisitorConversations(db, visitor.vid)
      : null,
  );
  if (!conversations) return error(403, "disabled");
  return json({ conversations });
}
