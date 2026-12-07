"use client";

import { RotateCwIcon, SendIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { replyAction } from "@/app/dashboard/inbox/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ACTION_ERRORS, REPLY_MAX } from "@/lib/inbox/reply";
import { type InboxTab, tabAfterReply } from "@/lib/inbox/tabs";
import { inboxHref } from "@/lib/inbox/view";

/** Teammate reply box. Enter sends, Shift+Enter adds a line. */
export function Composer({
  conversationId,
  tab,
}: {
  conversationId: string;
  tab: InboxTab;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [failed, setFailed] = useState<{ body: string; error: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const errorId = useId();

  function send(body: string) {
    if (inFlight.current || body.trim() === "") return;
    inFlight.current = true;
    setFailed(null);
    startTransition(async () => {
      try {
        const result = await replyAction(conversationId, body);
        if (result.ok) {
          setText((current) => (current === body ? "" : current));
          const next = tabAfterReply(tab);
          if (next !== tab) router.replace(inboxHref(next, conversationId));
        } else {
          setFailed({ body, error: result.error });
        }
      } catch {
        setFailed({ body, error: ACTION_ERRORS.failed });
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <form
      className="flex flex-col gap-2 border-t p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send(text);
      }}
    >
      <label htmlFor={`${errorId}-input`} className="sr-only">
        Reply
      </label>
      <div className="flex items-end gap-2">
        <Textarea
          id={`${errorId}-input`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send(text);
            }
          }}
          placeholder="Write a reply…"
          maxLength={REPLY_MAX}
          rows={2}
          aria-invalid={failed ? true : undefined}
          aria-describedby={failed ? errorId : undefined}
          className="max-h-48 min-h-10 resize-none"
        />
        <Button
          type="submit"
          variant="liquid"
          disabled={pending || text.trim() === ""}
          aria-busy={pending || undefined}
        >
          <SendIcon />
          {pending ? "Sending…" : "Send reply"}
        </Button>
      </div>
      {failed ? (
        <div
          id={errorId}
          role="alert"
          className="flex items-center gap-2 text-xs text-destructive"
        >
          <span>{failed.error}</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={pending}
            onClick={() => send(failed.body)}
          >
            <RotateCwIcon />
            Retry
          </Button>
        </div>
      ) : null}
    </form>
  );
}
