"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { closeAction } from "@/app/dashboard/inbox/actions";
import { Button } from "@/components/ui/button";
import { ACTION_ERRORS } from "@/lib/inbox/reply";
import { tabForState } from "@/lib/inbox/tabs";
import { inboxHref } from "@/lib/inbox/view";

/** Closes the Conversation, then follows it to the Closed tab. */
export function CloseButton({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-2">
      {error ? (
        <span
          role="alert"
          className="max-w-48 truncate text-xs text-destructive"
          title={error}
        >
          {error}
        </span>
      ) : null}
      <Button
        variant="glass"
        size="sm"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            try {
              const result = await closeAction(conversationId);
              if (result.ok) {
                router.replace(
                  inboxHref(tabForState("closed"), conversationId),
                );
              } else {
                setError(result.error);
              }
            } catch {
              setError(ACTION_ERRORS.failed);
            }
          });
        }}
      >
        {pending ? "Closing…" : "Close"}
      </Button>
    </div>
  );
}
