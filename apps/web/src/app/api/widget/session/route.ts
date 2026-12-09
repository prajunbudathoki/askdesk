import { upsertVisitor } from "@/lib/db/queries/widget-visitor";
import { withWorkspace } from "@/lib/db/with-workspace";
import { error, json, readJson } from "@/lib/widget/runtime/http";
import {
  pageUrlForOrigin,
  sessionRequestSchema,
} from "@/lib/widget/runtime/messages";
import {
  signVisitorToken,
  verifyGrant,
  verifyVisitorToken,
} from "@/lib/widget/runtime/tokens";
import { parseUserAgent } from "@/lib/widget/runtime/user-agent";

/**
 * Exchanges an embed grant (proof the page's origin is allowed) for a
 * visitor token. A still-valid token for the same Workspace keeps its
 * Visitor; anything else starts a new one (TECH-STACK §4 Visitors).
 */
export async function POST(request: Request) {
  const parsed = sessionRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return error(400, "bad_request");
  const { grant: grantToken, token, page } = parsed.data;

  const grant = await verifyGrant(grantToken);
  if (!grant) return error(401, "grant_expired");

  const previous = token ? await verifyVisitorToken(token) : null;
  const knownVisitorId = previous?.wid === grant.wid ? previous.vid : null;
  const { browser, os } = parseUserAgent(request.headers.get("user-agent"));

  const visitorId = await withWorkspace(grant.wid, (db) =>
    upsertVisitor(db, knownVisitorId, {
      pageUrl: pageUrlForOrigin(page?.url, grant.origin),
      browser,
      os,
    }),
  );

  const visitorToken = await signVisitorToken({
    vid: visitorId,
    wid: grant.wid,
    origin: grant.origin,
  });
  return json({ token: visitorToken });
}
