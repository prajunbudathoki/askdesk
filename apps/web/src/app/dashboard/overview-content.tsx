import { cn } from "cn";
import {
  ArrowRightIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { StateBadge } from "@/components/inbox/state-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getTeammate } from "@/lib/auth/teammate";
import {
  type ConversationListItem,
  listConversations,
} from "@/lib/db/queries/inbox";
import { getOverviewMetrics } from "@/lib/db/queries/overview";
import {
  getAssistantFeedback,
  getPreviousWeek,
} from "@/lib/db/queries/overview-extras";
import { withWorkspace } from "@/lib/db/with-workspace";
import { relativeTime, visitorLabel } from "@/lib/inbox/format";
import { inboxHref } from "@/lib/inbox/view";
import { type Delta, helpfulShare } from "@/lib/overview/deltas";
import { formatShare } from "@/lib/overview/metrics";
import { overviewTiles, type Tile } from "@/lib/overview/tiles";

const GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4";
const TILE = "flex flex-col gap-2 rounded-xl border bg-card p-4";
const QUEUE_SIZE = 5;

/** The whole Overview: one Workspace-scoped read, then the sections. */
export async function OverviewContent() {
  const teammate = await getTeammate();
  if (!teammate) redirect("/auth/sign-in?redirectTo=%2Fdashboard");

  const data = await withWorkspace(teammate.workspaceId, async (db) => {
    const [metrics, prev, feedback, waiting, recent] = await Promise.all([
      getOverviewMetrics(db),
      getPreviousWeek(db),
      getAssistantFeedback(db),
      listConversations(db, "waiting", teammate.id, QUEUE_SIZE),
      listConversations(db, "open", teammate.id, QUEUE_SIZE),
    ]);
    return { metrics, prev, feedback, waiting, recent };
  });

  const firstName = teammate.name.split(" ")[0] || teammate.name;
  const { metrics } = data;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-medium text-2xl leading-tight tracking-tight">
            Welcome back, {firstName}.
          </h1>
          <p className="text-muted-foreground text-sm">
            {metrics.waitingNow > 0
              ? `${metrics.waitingNow} ${metrics.waitingNow === 1 ? "Visitor is" : "Visitors are"} waiting for a Teammate.`
              : "Nobody is waiting for a Teammate."}
          </p>
        </div>
        <Button
          variant="liquid"
          render={<Link href="/dashboard/inbox" />}
          nativeButton={false}
        >
          Open Inbox
        </Button>
      </header>

      <section aria-label="Metrics" className={GRID}>
        {overviewTiles(metrics, data.prev).map((tile) =>
          tile.key === "waiting" ? (
            <Link
              key={tile.key}
              href="/dashboard/inbox?tab=waiting"
              className={cn(
                TILE,
                "group transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              )}
            >
              <TileBody tile={tile} waiting />
            </Link>
          ) : (
            <div key={tile.key} className={TILE}>
              <TileBody tile={tile} />
            </div>
          ),
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <QueueCard
          title="Needs you now"
          description="Waiting the longest first."
          items={data.waiting}
          total={metrics.waitingNow}
          viewAll={inboxHref("waiting")}
          empty="Nobody is waiting. New Handoffs appear here."
          time={(c) => c.handedOffAt ?? c.lastMessageAt}
          timeLabel="waiting"
          tab="waiting"
        />
        <QueueCard
          title="Recent activity"
          description="Open Conversations, latest first."
          items={data.recent}
          total={metrics.openNow}
          viewAll={inboxHref("open")}
          empty="No open Conversations."
          time={(c) => c.lastMessageAt}
          tab="open"
          showState
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <AssistantCard
          up={data.feedback.up}
          down={data.feedback.down}
          fresh={metrics.totalConversations === 0}
        />
        <SetupChecklistCard />
      </div>
    </>
  );
}

function DeltaText({ delta }: { delta: Delta | undefined }) {
  if (!delta) return null;
  return (
    <span
      className={cn(
        "text-xs",
        delta.tone === "good" && "text-success",
        delta.tone === "bad" && "text-destructive",
        delta.tone === "flat" && "text-muted-foreground",
      )}
    >
      {delta.text}
    </span>
  );
}

function TileBody({ tile, waiting }: { tile: Tile; waiting?: boolean }) {
  return (
    <>
      <span className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
        {waiting && (
          <span aria-hidden className="size-2 rounded-full bg-state-waiting" />
        )}
        {tile.label}
        {waiting && (
          <ArrowRightIcon
            aria-hidden
            className="ml-auto size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
          />
        )}
      </span>
      <span className="font-medium font-sans text-3xl tabular-nums tracking-tight">
        {tile.value}
      </span>
      <span className="text-muted-foreground text-xs">{tile.hint}</span>
      <DeltaText delta={tile.delta} />
    </>
  );
}

function QueueCard({
  title,
  description,
  items,
  total,
  viewAll,
  empty,
  time,
  timeLabel,
  tab,
  showState,
}: {
  title: string;
  description: string;
  items: ConversationListItem[];
  total: number;
  viewAll: string;
  empty: string;
  time: (c: ConversationListItem) => Date;
  timeLabel?: string;
  tab: "waiting" | "open";
  showState?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {items.length === 0 ? (
          <p className="py-6 text-center text-muted-foreground text-sm">
            {empty}
          </p>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {items.map((c) => (
              <li key={c.id}>
                <Link
                  href={inboxHref(tab, c.id)}
                  className="flex flex-col gap-0.5 rounded-md px-2 py-2 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium text-sm">
                      {visitorLabel(c.visitorLabelNumber)}
                    </span>
                    {showState && <StateBadge state={c.state} />}
                    <span className="ml-auto shrink-0 text-muted-foreground text-xs tabular-nums">
                      {relativeTime(time(c))}
                      {timeLabel ? ` ${timeLabel}` : ""}
                    </span>
                  </span>
                  <span className="truncate text-muted-foreground text-sm">
                    {c.preview ?? "No messages yet."}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {total > items.length && (
          <Link
            href={viewAll}
            className="inline-flex items-center gap-1 self-start rounded-md text-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            View all {total}
            <ArrowRightIcon aria-hidden className="size-3.5" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

function AssistantCard({
  up,
  down,
  fresh,
}: {
  up: number;
  down: number;
  fresh: boolean;
}) {
  const helpful = helpfulShare(up, down);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Assistant</CardTitle>
        <CardDescription>
          How Visitors rated its replies, last 7 days.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-end gap-4">
          <span className="font-medium text-3xl tabular-nums tracking-tight">
            {helpful === null ? "—" : formatShare(helpful)}
          </span>
          <span className="pb-1 text-muted-foreground text-xs">
            {helpful === null
              ? fresh
                ? "No Conversations yet."
                : "No ratings in the last 7 days."
              : "found it helpful"}
          </span>
          <span className="ml-auto flex items-center gap-3 pb-1 text-muted-foreground text-sm tabular-nums">
            <span className="flex items-center gap-1" title="Helpful">
              <ThumbsUpIcon aria-hidden className="size-3.5" />
              <span className="sr-only">Helpful:</span>
              {up}
            </span>
            <span className="flex items-center gap-1" title="Not helpful">
              <ThumbsDownIcon aria-hidden className="size-3.5" />
              <span className="sr-only">Not helpful:</span>
              {down}
            </span>
          </span>
        </div>
        <div className="flex items-start gap-2.5 rounded-lg border border-state-waiting/40 bg-state-waiting/5 p-3 text-sm">
          <TriangleAlertIcon
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-state-waiting"
          />
          <p>
            No Documents yet: the Assistant is handing everything to your team.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

const SETUP_STEPS = [
  "Upload a Document",
  "Set up and install the widget",
  "Add an Allowed domain",
] as const;

function SetupChecklistCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Set up Ask Desk</CardTitle>
        <CardDescription>
          The Assistant answers from your Documents once the widget is live.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col divide-y">
          {SETUP_STEPS.map((step, i) => (
            <li
              key={step}
              className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
            >
              <span
                aria-hidden
                className="flex size-5 shrink-0 items-center justify-center rounded-full border text-muted-foreground text-xs tabular-nums"
              >
                {i + 1}
              </span>
              <span className="flex-1 text-sm">{step}</span>
              <span className="rounded-full border px-2 py-0.5 text-muted-foreground text-xs">
                Coming soon
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

export function OverviewSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-52" />
      </div>
      <div className={GRID}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={TILE}>
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-9 w-16" />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}
