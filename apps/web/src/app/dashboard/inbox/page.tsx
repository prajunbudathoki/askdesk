import { cn } from "cn";
import type { Metadata } from "next";
import type * as React from "react";
import { Suspense } from "react";
import {
  ConversationList,
  ConversationListSkeleton,
} from "@/components/inbox/conversation-list";
import {
  ConversationView,
  ConversationViewSkeleton,
  NoConversationSelected,
} from "@/components/inbox/conversation-view";
import { InboxFrame } from "@/components/inbox/inbox-frame";
import { type InboxTab, parseTab } from "@/lib/inbox/tabs";
import { firstParam } from "@/lib/inbox/view";

export const metadata: Metadata = {
  title: "Inbox · Ask Desk",
};

export default function InboxPage({
  searchParams,
}: PageProps<"/dashboard/inbox">) {
  return (
    <Suspense fallback={<InboxLayout tab="waiting" selected={false} />}>
      <Inbox searchParams={searchParams} />
    </Suspense>
  );
}

async function Inbox({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard/inbox">["searchParams"];
}) {
  const params = await searchParams;
  const tab = parseTab(firstParam(params.tab));
  const selectedId = firstParam(params.c) || undefined;
  return (
    <InboxLayout tab={tab} selected={Boolean(selectedId)}>
      <Suspense
        key={`list-${tab}`}
        fallback={<ConversationListSkeleton tab={tab} />}
      >
        <ConversationList tab={tab} selectedId={selectedId} />
      </Suspense>
      {selectedId ? (
        <Suspense key={selectedId} fallback={<ConversationViewSkeleton />}>
          <ConversationView conversationId={selectedId} tab={tab} />
        </Suspense>
      ) : (
        <NoConversationSelected />
      )}
    </InboxLayout>
  );
}

/**
 * List | thread | details. On phones only one pane shows: the list, or the
 * thread once a Conversation is selected.
 */
function InboxLayout({
  tab,
  selected,
  children,
}: {
  tab: InboxTab;
  selected: boolean;
  children?: [React.ReactNode, React.ReactNode];
}) {
  const [list, conversation] = children ?? [
    <ConversationListSkeleton key="list" tab={tab} />,
    <ConversationViewSkeleton key="thread" />,
  ];
  return (
    <InboxFrame>
      <div className="flex h-[calc(100svh-var(--header-height))] min-h-0 md:h-[calc(100svh-var(--header-height)-1rem)]">
        <div
          className={cn(
            "w-full shrink-0 overflow-y-auto md:w-[320px] md:border-r",
            selected ? "hidden md:block" : "block",
          )}
        >
          {list}
        </div>
        <div
          className={cn("min-w-0 flex-1", selected ? "flex" : "hidden md:flex")}
        >
          {conversation}
        </div>
      </div>
    </InboxFrame>
  );
}
