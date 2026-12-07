import type { ConversationState } from "@askdesk/core";
import { cn } from "cn";
import { STATE_DOT, STATE_LABEL, STATE_TEXT } from "@/lib/inbox/view";

export function StateDot({
  state,
  className,
}: {
  state: ConversationState;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        STATE_DOT[state],
        className,
      )}
    />
  );
}

/** A state as a mark: colored dot, label in the state color (Closed: muted). */
export function StateBadge({ state }: { state: ConversationState }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full border px-2 text-xs font-medium",
        STATE_TEXT[state],
      )}
    >
      <StateDot state={state} className="size-1.5" />
      {STATE_LABEL[state]}
    </span>
  );
}
