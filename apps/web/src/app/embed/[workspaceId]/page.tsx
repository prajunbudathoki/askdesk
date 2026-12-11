import type { Metadata } from "next";
import { io } from "next/cache";
import { headers } from "next/headers";
import { Suspense } from "react";
import { WidgetApp } from "@/components/widget/widget-app";
import { WidgetDisabled } from "@/components/widget/widget-disabled";
import {
  getEmbedWorkspace,
  markWidgetSeen,
} from "@/lib/db/queries/widget-visitor";
import { withWorkspace } from "@/lib/db/with-workspace";
import { isOriginAllowed } from "@/lib/settings/domains";
import { isPlausibleWorkspaceId, originOf } from "@/lib/widget/runtime/http";
import { signGrant } from "@/lib/widget/runtime/tokens";

export const metadata: Metadata = {
  title: "Chat",
  robots: { index: false, follow: false },
};

/**
 * The widget iframe (`/widget.js` points here). Frameable by any site
 * (next.config.ts); it only starts when the embedding page's origin, from the
 * Referer browsers send for iframe navigations, is an Allowed domain.
 */
export default function EmbedPage({
  params,
}: PageProps<"/embed/[workspaceId]">) {
  return (
    <>
      {/* The iframe is transparent around the launcher and panel. */}
      <style>{"html,body{background:transparent!important}"}</style>
      <Suspense fallback={null}>
        <Embed params={params} />
      </Suspense>
    </>
  );
}

async function Embed({
  params,
}: {
  params: PageProps<"/embed/[workspaceId]">["params"];
}) {
  const { workspaceId } = await params;
  const origin = originOf((await headers()).get("referer"));
  if (!origin || !isPlausibleWorkspaceId(workspaceId))
    return <WidgetDisabled />;

  // Per-request work (DB connection, signed grant): keep it out of prerender.
  await io();
  // RLS scopes these reads to the Workspace in the URL; it is not trusted for
  // anything else. Only an existing Workspace with a matching origin starts.
  const workspace = await withWorkspace(workspaceId, async (db) => {
    const found = await getEmbedWorkspace(db);
    if (!found || !isOriginAllowed(origin, found.domains)) return null;
    await markWidgetSeen(db, workspaceId, origin);
    return found;
  });
  if (!workspace) return <WidgetDisabled />;

  const grant = await signGrant({ wid: workspaceId, origin });
  return (
    <WidgetApp
      workspaceId={workspaceId}
      origin={origin}
      grant={grant}
      settings={workspace.settings}
    />
  );
}
