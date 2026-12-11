"use client";

import { LoaderCircleIcon, SendIcon } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import {
  COPY,
  MESSAGE_MAX,
  type VisitorConversation,
  type VisitorMessage,
} from "@/lib/widget/runtime/messages";
import type { WidgetSettings } from "@/lib/widget/settings";
import {
  type Accent,
  AssistantBubble,
  Disclosure,
  SystemLine,
  TeammateBubble,
  TypingLine,
  VisitorBubble,
  WidgetHeader,
} from "./parts";
import type { SendResult } from "./widget-app";

const COUNTER_FROM = MESSAGE_MAX - 200;

export type PanelStatus = "loading" | "ready" | "error" | "expired";

export function WidgetPanel({
  id,
  settings,
  accent,
  onAccent,
  fullScreen,
  conversations,
  assistantTyping,
  status,
  onRetryLoad,
  onSend,
  onClose,
}: Accent & {
  id: string;
  settings: WidgetSettings;
  fullScreen: boolean;
  /** Newest first, as the API returns them. */
  conversations: VisitorConversation[];
  /** The Assistant is working on a reply to the latest Visitor message. */
  assistantTyping: boolean;
  status: PanelStatus;
  onRetryLoad: () => void;
  onSend: (body: string, conversationId?: string) => Promise<SendResult>;
  onClose: () => void;
}) {
  const titleId = `${id}-title`;
  const latest = conversations[0];
  const latestClosed = latest?.state === "closed";
  const [startingNew, setStartingNew] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLDivElement>(null);
  const oldestFirst = [...conversations].reverse();
  const messageCount = conversations.reduce((n, c) => n + c.messages.length, 0);

  // Keep the newest message in view as messages arrive.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when the count or pending changes
  useLayoutEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messageCount, pending, status, assistantTyping]);

  // A new Conversation starts once the Visitor's message lands.
  useEffect(() => {
    if (!latestClosed) setStartingNew(false);
  }, [latestClosed]);

  useEffect(() => {
    if (!fullScreen) return;
    closeRef.current?.querySelector("button")?.focus();
  }, [fullScreen]);

  const showComposer = status === "ready" && (!latestClosed || startingNew);

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
      className={cn(
        "absolute flex flex-col overflow-hidden bg-card text-sm",
        "motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:animate-in motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)]",
        fullScreen
          ? "inset-0"
          : "right-5 bottom-[88px] h-[min(600px,calc(100%-104px))] w-[380px] max-w-[calc(100%-40px)] rounded-[10px] border shadow-[0_16px_48px_rgba(0,0,0,0.45)]",
      )}
    >
      <div ref={closeRef}>
        <WidgetHeader
          name={settings.assistantName}
          accent={accent}
          onAccent={onAccent}
          onClose={onClose}
          titleId={titleId}
        />
      </div>

      <div
        ref={threadRef}
        role="log"
        aria-live="polite"
        aria-label="Messages"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4 [scrollbar-color:#333_transparent] [scrollbar-width:thin]"
      >
        <AssistantBubble
          name={settings.assistantName}
          body={settings.greeting}
          accent={accent}
          onAccent={onAccent}
        />
        {oldestFirst.map((c, i) => (
          <ConversationThread
            key={c.id}
            conversation={c}
            showDivider={i > 0}
            accent={accent}
            onAccent={onAccent}
          />
        ))}
        {pending !== null && (
          <VisitorBubble accent={accent} onAccent={onAccent} pending>
            {pending}
            <span className="sr-only"> (sending)</span>
          </VisitorBubble>
        )}
        {assistantTyping && pending === null && (
          <TypingLine name={settings.assistantName} />
        )}
        {status === "loading" && (
          <span className="flex items-center gap-2 self-center text-muted-foreground text-xs">
            <LoaderCircleIcon
              aria-hidden
              className="size-3.5 motion-safe:animate-spin"
            />
            Loading…
          </span>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-t px-3 pt-3 pb-2">
        {status === "error" || status === "expired" ? (
          <StatusNotice
            text={
              status === "expired"
                ? "This chat timed out. Reload to keep chatting."
                : COPY.loadFailed
            }
            action={status === "expired" ? "Reload" : "Try again"}
            onAction={onRetryLoad}
          />
        ) : latestClosed && !startingNew ? (
          <div className="flex flex-col items-center gap-2 py-1">
            <p className="text-muted-foreground text-xs">{COPY.closed}</p>
            <button
              type="button"
              onClick={() => setStartingNew(true)}
              className="h-10 rounded-md border border-[rgba(198,198,198,0.55)] px-4 font-medium text-sm tracking-[-0.02em] outline-none transition-colors hover:border-[rgba(220,230,255,0.8)] focus-visible:ring-2 focus-visible:ring-[rgba(186,208,255,0.9)] group-data-[mobile=true]/widget:h-12"
            >
              Start a new Conversation
            </button>
          </div>
        ) : (
          <Composer
            disabled={!showComposer}
            autoFocus={!fullScreen || startingNew}
            accent={accent}
            onAccent={onAccent}
            onPending={setPending}
            onSend={(body) =>
              onSend(body, latestClosed ? undefined : latest?.id)
            }
          />
        )}
        <Disclosure />
      </div>
    </section>
  );
}

function ConversationThread({
  conversation,
  showDivider,
  accent,
  onAccent,
}: Accent & { conversation: VisitorConversation; showDivider: boolean }) {
  return (
    <>
      {showDivider && (
        <div
          aria-hidden
          className="my-1 flex items-center gap-3 text-[11px] text-muted-foreground"
        >
          <span className="h-px flex-1 bg-[rgba(255,255,255,0.12)]" />
          {new Date(conversation.createdAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}
          <span className="h-px flex-1 bg-[rgba(255,255,255,0.12)]" />
        </div>
      )}
      {conversation.messages.map((m) => (
        <Message key={m.id} message={m} accent={accent} onAccent={onAccent} />
      ))}
    </>
  );
}

function Message({
  message,
  accent,
  onAccent,
}: Accent & { message: VisitorMessage }) {
  const arrive =
    "motion-safe:fade-in-0 motion-safe:animate-in motion-safe:duration-200";
  switch (message.sender) {
    case "visitor":
      return (
        <div className={cn("flex flex-col", arrive)}>
          <VisitorBubble accent={accent} onAccent={onAccent}>
            {message.body}
          </VisitorBubble>
        </div>
      );
    case "assistant":
      return (
        <div className={arrive}>
          <AssistantBubble
            name={message.name ?? "Assistant"}
            body={message.body}
            accent={accent}
            onAccent={onAccent}
          />
        </div>
      );
    case "teammate":
      return (
        <div className={arrive}>
          <TeammateBubble name={message.name} body={message.body} />
        </div>
      );
    case "system":
      return <SystemLine>{message.body}</SystemLine>;
  }
}

function StatusNotice({
  text,
  action,
  onAction,
}: {
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-md border border-[rgba(255,100,103,0.35)] px-3 py-2"
    >
      <p className="text-[#ff6467] text-xs">{text}</p>
      <button
        type="button"
        onClick={onAction}
        className="h-9 shrink-0 rounded-md border px-3 font-medium text-xs outline-none hover:border-[rgba(220,230,255,0.8)] focus-visible:ring-2 focus-visible:ring-[rgba(186,208,255,0.9)] group-data-[mobile=true]/widget:h-11"
      >
        {action}
      </button>
    </div>
  );
}

function Composer({
  disabled,
  autoFocus,
  accent,
  onAccent,
  onPending,
  onSend,
}: Accent & {
  disabled: boolean;
  autoFocus: boolean;
  onPending: (body: string | null) => void;
  onSend: (body: string) => Promise<SendResult>;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const counterId = "askdesk-composer-counter";
  const errorId = "askdesk-composer-error";

  useEffect(() => {
    if (autoFocus && !disabled) inputRef.current?.focus();
  }, [autoFocus, disabled]);

  const length = draft.trim().length;
  const tooLong = length > MESSAGE_MAX;
  const canSend = !disabled && !sending && length > 0 && !tooLong;

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!canSend) return;
    const body = draft.trim();
    setSending(true);
    setError(null);
    setDraft("");
    onPending(body);
    const result = await onSend(body);
    onPending(null);
    setSending(false);
    if (!result.ok) {
      setDraft((current) => current || body);
      setError(result.error);
    }
    inputRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      {error && (
        <div
          id={errorId}
          role="alert"
          className="flex items-center justify-between gap-2 text-xs"
        >
          <span className="text-[#ff6467]">{error}</span>
          <button
            type="submit"
            disabled={!canSend}
            className="shrink-0 rounded px-1 font-medium text-foreground underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-[rgba(186,208,255,0.9)] disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      )}
      <div className="flex items-end gap-2 rounded-md border bg-secondary py-1.5 pr-1.5 pl-3 focus-within:border-[rgba(220,230,255,0.6)]">
        <label htmlFor="askdesk-composer" className="sr-only">
          Message
        </label>
        <textarea
          id="askdesk-composer"
          ref={inputRef}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={onKeyDown}
          disabled={disabled}
          rows={1}
          maxLength={MESSAGE_MAX + 500}
          placeholder="Write a message…"
          aria-invalid={tooLong || undefined}
          aria-describedby={
            [length >= COUNTER_FROM ? counterId : null, error ? errorId : null]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className="field-sizing-content max-h-32 min-h-8 flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60 group-data-[mobile=true]/widget:text-base"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label={sending ? "Sending" : "Send"}
          className="flex size-8 shrink-0 items-center justify-center rounded-md outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-[rgba(186,208,255,0.9)] disabled:opacity-50 group-data-[mobile=true]/widget:size-11"
          style={{ backgroundColor: accent, color: onAccent }}
        >
          {sending ? (
            <LoaderCircleIcon
              aria-hidden
              className="size-3.5 motion-safe:animate-spin"
            />
          ) : (
            <SendIcon aria-hidden className="size-3.5" />
          )}
        </button>
      </div>
      {length >= COUNTER_FROM && (
        <p
          id={counterId}
          className={cn(
            "text-right text-[11px] tabular-nums",
            tooLong ? "text-[#ff6467]" : "text-muted-foreground",
          )}
        >
          {length.toLocaleString("en-US")} /{" "}
          {MESSAGE_MAX.toLocaleString("en-US")}
        </p>
      )}
    </form>
  );
}
