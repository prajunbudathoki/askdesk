import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { COPY } from "@/lib/widget/runtime/messages";

// Presentational pieces shared by the live widget and the Overview preview.
// Accent only on the header, launcher, Visitor bubbles and send button
// (DESIGN §2 Widget accent); everything else uses the dark palette.

export type Accent = { accent: string; onAccent: string };

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || "?";

export function WidgetHeader({
  name,
  accent,
  onAccent,
  onClose,
  titleId,
}: Accent & {
  name: string;
  /** Live widget only; the preview renders a static chevron. */
  onClose?: () => void;
  titleId?: string;
}) {
  return (
    <div
      className="flex shrink-0 items-center gap-3 px-4 py-3 transition-colors duration-200 motion-reduce:transition-none"
      style={{ backgroundColor: accent, color: onAccent }}
    >
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full font-semibold text-sm"
        style={{ backgroundColor: onAccent, color: accent }}
      >
        {initial(name)}
      </span>
      <span className="grid min-w-0 flex-1 leading-tight">
        <span id={titleId} className="truncate font-medium text-[15px]">
          {name}
        </span>
        <span className="truncate text-xs opacity-75">Ask us anything</span>
      </span>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="-mr-2 flex size-10 shrink-0 items-center justify-center rounded-md opacity-80 outline-none transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current group-data-[mobile=true]/widget:size-12"
        >
          <ChevronDownIcon aria-hidden className="size-5" />
        </button>
      ) : (
        <ChevronDownIcon aria-hidden className="size-4 opacity-75" />
      )}
    </div>
  );
}

export function AssistantBubble({
  name,
  body,
  accent,
  onAccent,
}: Accent & { name: string; body: string }) {
  return (
    <div className="flex max-w-[90%] items-end gap-2">
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-full font-semibold text-[11px]"
        style={{ backgroundColor: accent, color: onAccent }}
      >
        {initial(name)}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
          <span className="truncate">{name}</span>
          <span className="rounded-[5px] border px-1 py-px font-medium text-[10px] text-foreground leading-none">
            AI
          </span>
        </span>
        <p className="whitespace-pre-wrap rounded-[10px] bg-secondary px-3 py-2 text-sm [overflow-wrap:anywhere]">
          {body}
        </p>
      </div>
    </div>
  );
}

export function TeammateBubble({
  name,
  body,
}: {
  name: string | null;
  body: string;
}) {
  const label = name ?? "Teammate";
  return (
    <div className="flex max-w-[90%] items-end gap-2">
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#1f1f1f] font-semibold text-[11px] text-foreground"
      >
        {initial(label)}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-muted-foreground text-xs">{label}</span>
        <p className="whitespace-pre-wrap rounded-[10px] bg-secondary px-3 py-2 text-sm [overflow-wrap:anywhere]">
          {body}
        </p>
      </div>
    </div>
  );
}

export function VisitorBubble({
  accent,
  onAccent,
  children,
  pending,
}: Accent & { children: ReactNode; pending?: boolean }) {
  return (
    <p
      className="max-w-[85%] self-end whitespace-pre-wrap rounded-[10px] px-3 py-2 text-sm transition-opacity [overflow-wrap:anywhere] data-[pending=true]:opacity-60"
      data-pending={pending ? "true" : undefined}
      style={{ backgroundColor: accent, color: onAccent }}
    >
      {children}
    </p>
  );
}

/** Subtle "… is typing" while the Assistant works on a reply. No looping motion (DESIGN §6). */
export function TypingLine({ name }: { name: string }) {
  return (
    <p className="self-start text-muted-foreground text-xs motion-safe:fade-in-0 motion-safe:animate-in motion-safe:duration-200">
      {name} is typing…
    </p>
  );
}

export function SystemLine({ children }: { children: ReactNode }) {
  return (
    <p className="self-center px-4 text-center text-muted-foreground text-xs">
      {children}
    </p>
  );
}

export function Disclosure() {
  return (
    <p className="text-center text-[11px] text-muted-foreground">
      {COPY.disclosure}
    </p>
  );
}
