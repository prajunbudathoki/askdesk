import { cn } from "cn";
import {
  ArrowLeftIcon,
  MessageSquareOffIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getTeammate } from "@/lib/auth/teammate";
import {
  type ConversationDetail,
  getConversation,
  type ThreadMessage,
} from "@/lib/db/queries/inbox";
import { withWorkspace } from "@/lib/db/with-workspace";
import { formatDateTime, visitorLabel } from "@/lib/inbox/format";
import { type InboxTab, tabForState } from "@/lib/inbox/tabs";
import { inboxHref, STATE_LABEL, STATE_TEXT } from "@/lib/inbox/view";
import { CloseButton } from "./close-button";
import { Composer } from "./composer";
import { DetailsPane, DetailsToggle } from "./inbox-frame";
import { Passages } from "./passages";
import { StateBadge, StateDot } from "./state-badge";

/** Thread + Visitor details for one Conversation. Reads the DB. */
export async function ConversationView({
  conversationId,
  tab,
}: {
  conversationId: string;
  tab: InboxTab;
}) {
  const teammate = await getTeammate();
  if (!teammate) redirect("/auth/sign-in");
  const conversation = await withWorkspace(teammate.workspaceId, (db) =>
    getConversation(db, conversationId),
  );

  if (!conversation) {
    return (
      <section className="flex flex-1 flex-col">
        <ThreadTopBar tab={tab} />
        <p className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
          Conversation not found.
        </p>
      </section>
    );
  }

  const label = visitorLabel(conversation.visitor.labelNumber);
  const closed = conversation.state === "closed";

  return (
    <>
      <section
        aria-label={`Conversation with ${label}`}
        className="flex min-w-0 flex-1 flex-col"
      >
        <header className="flex min-h-14 shrink-0 items-center gap-2 border-b px-3 md:px-4">
          <BackToList tab={tab} />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            <h2 className="truncate text-sm font-medium">{label}</h2>
            <StateBadge state={conversation.state} />
            {conversation.handlingTeammateName ? (
              <span className="truncate text-xs text-muted-foreground">
                Handled by {conversation.handlingTeammateName}
              </span>
            ) : null}
          </div>
          {closed ? null : <CloseButton conversationId={conversation.id} />}
          <DetailsToggle />
        </header>

        {/* column-reverse keeps the scroll pinned to the newest message */}
        <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
          <ol className="flex flex-col gap-3 p-4">
            {conversation.messages.map((m) => (
              <li key={m.id} className="flex flex-col">
                <MessageItem message={m} />
              </li>
            ))}
          </ol>
        </div>

        {closed ? (
          <p className="border-t p-4 text-center text-sm text-muted-foreground">
            This Conversation is closed.
          </p>
        ) : (
          <Composer
            key={conversation.id}
            conversationId={conversation.id}
            tab={tab}
          />
        )}
      </section>

      <DetailsPane>
        <VisitorDetails conversation={conversation} />
      </DetailsPane>
    </>
  );
}

function BackToList({ tab }: { tab: InboxTab }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="md:hidden"
      aria-label="Back to Conversations"
      render={<Link href={inboxHref(tab)} />}
      nativeButton={false}
    >
      <ArrowLeftIcon />
    </Button>
  );
}

function ThreadTopBar({ tab }: { tab: InboxTab }) {
  return (
    <div className="flex min-h-14 items-center border-b px-3 md:hidden">
      <BackToList tab={tab} />
    </div>
  );
}

function MessageItem({ message: m }: { message: ThreadMessage }) {
  const time = (
    <time
      dateTime={m.createdAt.toISOString()}
      className="text-xs text-muted-foreground"
    >
      {formatDateTime(m.createdAt)}
    </time>
  );

  if (m.sender === "system") {
    return (
      <p className="self-center px-4 text-center text-xs break-words text-muted-foreground">
        {m.body} · {time}
      </p>
    );
  }

  const fromTeammate = m.sender === "teammate";
  const fromAssistant = m.sender === "assistant";
  return (
    <div
      className={cn(
        "flex max-w-[85%] min-w-0 flex-col gap-1 md:max-w-[75%]",
        fromTeammate ? "items-end self-end" : "items-start self-start",
      )}
    >
      <div className="flex items-center gap-1.5 text-xs">
        {fromTeammate ? (
          <span className="font-medium">{m.teammateName ?? "Teammate"}</span>
        ) : fromAssistant ? (
          <>
            <span className="font-medium">Assistant</span>
            <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
              AI
            </Badge>
          </>
        ) : (
          <span className="font-medium">Visitor</span>
        )}
        {time}
      </div>
      <div
        className={cn(
          "rounded-lg border px-3 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap",
          fromTeammate ? "bg-accent" : "bg-card",
        )}
      >
        {m.body}
      </div>
      {fromAssistant && (m.rating || m.sources?.length) ? (
        <div className="flex w-full flex-col gap-1.5">
          {m.rating ? (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              {m.rating === "up" ? (
                <ThumbsUpIcon className="size-3.5" aria-hidden />
              ) : (
                <ThumbsDownIcon className="size-3.5" aria-hidden />
              )}
              {m.rating === "up" ? "Rated helpful" : "Rated not helpful"}
            </span>
          ) : null}
          {m.sources?.length ? <Passages sources={m.sources} /> : null}
        </div>
      ) : null}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

function VisitorDetails({
  conversation: c,
}: {
  conversation: ConversationDetail;
}) {
  const v = c.visitor;
  const device = [v.browser, v.os].filter(Boolean).join(" on ");
  return (
    <div className="flex flex-col gap-6 p-4">
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">{visitorLabel(v.labelNumber)}</h3>
        <dl className="flex flex-col gap-3">
          <Field label="Current page">
            {v.lastPageUrl ? (
              <span className="block truncate" title={v.lastPageUrl}>
                {v.lastPageUrl}
              </span>
            ) : (
              <span className="text-muted-foreground">Unknown</span>
            )}
          </Field>
          <Field label="Browser">
            {device || <span className="text-muted-foreground">Unknown</span>}
          </Field>
          <Field label="First seen">{formatDateTime(v.firstSeenAt)}</Field>
          <Field label="Last seen">{formatDateTime(v.lastSeenAt)}</Field>
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">Conversation</h3>
        <dl className="flex flex-col gap-3">
          <Field label="State">
            <span
              className={cn("flex items-center gap-1.5", STATE_TEXT[c.state])}
            >
              <StateDot state={c.state} />
              {STATE_LABEL[c.state]}
            </span>
          </Field>
          <Field label="Handling Teammate">
            {c.handlingTeammateName ?? (
              <span className="text-muted-foreground">None yet</span>
            )}
          </Field>
          <Field label="Started">{formatDateTime(c.createdAt)}</Field>
          <Field label="Handed off">
            {c.handedOffAt ? (
              formatDateTime(c.handedOffAt)
            ) : (
              <span className="text-muted-foreground">Not handed off</span>
            )}
          </Field>
        </dl>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Past Conversations</h3>
        {c.pastConversations.length === 0 ? (
          <p className="text-sm text-muted-foreground">None.</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {c.pastConversations.map((p) => (
              <li key={p.id}>
                <Link
                  href={inboxHref(tabForState(p.state), p.id)}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <StateDot state={p.state} />
                  <span className="flex-1">{formatDateTime(p.createdAt)}</span>
                  <span className={cn("text-xs", STATE_TEXT[p.state])}>
                    {STATE_LABEL[p.state]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function ConversationViewSkeleton() {
  return (
    <section aria-busy="true" className="flex flex-1 flex-col">
      <div className="flex min-h-14 items-center gap-2 border-b px-4">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <div className="flex flex-1 flex-col justify-end gap-3 p-4">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-12 w-1/2 self-end" />
        <Skeleton className="h-16 w-3/5" />
      </div>
    </section>
  );
}

export function NoConversationSelected() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border bg-card text-muted-foreground">
        <MessageSquareOffIcon className="size-4" />
      </div>
      <p className="text-sm text-muted-foreground">
        Select a Conversation to read it.
      </p>
    </div>
  );
}
