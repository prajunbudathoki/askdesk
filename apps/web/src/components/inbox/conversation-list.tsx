import { cn } from "cn";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { getTeammate } from "@/lib/auth/teammate";
import {
  type ConversationListItem,
  getInboxCounts,
  listConversations,
} from "@/lib/db/queries/inbox";
import { withWorkspace } from "@/lib/db/with-workspace";
import { relativeTime, visitorLabel } from "@/lib/inbox/format";
import { INBOX_TAB_ORDER, INBOX_TABS, type InboxTab } from "@/lib/inbox/tabs";
import { inboxHref, STATE_LABEL } from "@/lib/inbox/view";
import { StateDot } from "./state-badge";

const SENDER_PREFIX = { teammate: "You: ", assistant: "Assistant: " } as const;

/** Tabs with counts, then the selected tab's Conversations. Reads the DB. */
export async function ConversationList({
  tab,
  selectedId,
}: {
  tab: InboxTab;
  selectedId: string | undefined;
}) {
  const teammate = await getTeammate();
  if (!teammate) redirect("/auth/sign-in");
  const [counts, items] = await withWorkspace(teammate.workspaceId, (db) =>
    Promise.all([
      getInboxCounts(db, teammate.id),
      listConversations(db, tab, teammate.id),
    ]),
  );
  const now = new Date();

  return (
    <>
      <InboxTabs tab={tab} counts={counts} />
      {items.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
          {INBOX_TABS[tab].empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5 p-2">
          {items.map((item) => (
            <li key={item.id}>
              <ConversationRow
                item={item}
                tab={tab}
                selected={item.id === selectedId}
                viewerName={teammate.name}
                now={now}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function InboxTabs({
  tab,
  counts,
}: {
  tab: InboxTab;
  counts?: Record<InboxTab, number>;
}) {
  return (
    <nav
      aria-label="Inbox tabs"
      className="sticky top-0 z-10 flex gap-1 border-b bg-background p-2"
    >
      {INBOX_TAB_ORDER.map((t) => {
        const active = t === tab;
        return (
          <Link
            key={t}
            href={inboxHref(t)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-7 flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
              active && "bg-accent text-foreground",
            )}
          >
            {INBOX_TABS[t].label}
            {counts ? (
              <span
                className={cn(
                  "tabular-nums",
                  t === "waiting" && counts.waiting > 0
                    ? "text-state-waiting"
                    : "text-muted-foreground",
                )}
              >
                {counts[t]}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function ConversationRow({
  item,
  tab,
  selected,
  viewerName,
  now,
}: {
  item: ConversationListItem;
  tab: InboxTab;
  selected: boolean;
  viewerName: string;
  now: Date;
}) {
  const prefix =
    item.previewSender === "teammate"
      ? item.handlingTeammateName === viewerName
        ? SENDER_PREFIX.teammate
        : ""
      : item.previewSender === "assistant"
        ? SENDER_PREFIX.assistant
        : "";
  const time =
    tab === "waiting" && item.handedOffAt
      ? item.handedOffAt
      : item.lastMessageAt;
  return (
    <Link
      href={inboxHref(tab, item.id)}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex flex-col gap-1 rounded-md px-3 py-2.5 outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring",
        selected && "bg-accent hover:bg-accent",
      )}
    >
      <span className="flex items-center gap-2">
        <StateDot state={item.state} />
        <span className="sr-only">{STATE_LABEL[item.state]}:</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {visitorLabel(item.visitorLabelNumber)}
        </span>
        <time
          dateTime={time.toISOString()}
          className="shrink-0 text-xs text-muted-foreground tabular-nums"
        >
          {relativeTime(time, now)}
        </time>
      </span>
      <span className="truncate pl-4 text-xs text-muted-foreground">
        {item.preview ? `${prefix}${item.preview}` : "No messages yet."}
      </span>
    </Link>
  );
}

export function ConversationListSkeleton({ tab }: { tab: InboxTab }) {
  return (
    <div aria-busy="true">
      <InboxTabs tab={tab} />
      <div className="flex flex-col gap-1 p-2">
        {Array.from({ length: 6 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <div key={i} className="flex flex-col gap-2 px-3 py-2.5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
