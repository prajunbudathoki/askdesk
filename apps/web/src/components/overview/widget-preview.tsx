"use client";

import { ChevronDownIcon, MessageCircleIcon, SendIcon } from "lucide-react";
import { accentTextColor, type WidgetSettings } from "@/lib/widget/settings";

export type PreviewMode = "new" | "conversation";

const SAMPLE_QUESTION = "How do I pause a recurring invoice?";
const SAMPLE_ANSWER =
  "Open the invoice, choose Pause schedule and confirm. You can resume it any time.";

/** A static mock of the widget on a customer's site, driven by the form. */
export function WidgetPreview({
  settings,
  mode,
}: {
  settings: WidgetSettings;
  mode: PreviewMode;
}) {
  const accent = settings.accentColor;
  const onAccent = accentTextColor(accent);
  const name = settings.assistantName.trim() || "Assistant";
  const greeting = settings.greeting.trim() || "Hi there!";

  return (
    <div
      aria-label="Widget preview"
      role="img"
      className="overflow-hidden rounded-[10px] border bg-[#050505]"
    >
      <div className="flex items-center gap-3 border-b px-3 py-2">
        <span aria-hidden className="flex gap-1">
          <span className="size-2 rounded-full bg-white/15" />
          <span className="size-2 rounded-full bg-white/15" />
          <span className="size-2 rounded-full bg-white/15" />
        </span>
        <span className="flex-1 truncate rounded-md border bg-secondary px-3 py-1 text-center text-muted-foreground text-xs">
          yourwebsite.com
        </span>
      </div>

      <div className="flex flex-col items-end gap-3 p-4">
        <div className="flex w-full max-w-[340px] flex-col overflow-hidden rounded-[10px] border bg-card shadow-2xl">
          <div
            className="flex items-center gap-3 px-4 py-3 transition-colors duration-200"
            style={{ backgroundColor: accent, color: onAccent }}
          >
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-full font-semibold text-sm"
              style={{ backgroundColor: onAccent, color: accent }}
            >
              {name.charAt(0).toUpperCase()}
            </span>
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="truncate font-medium text-[15px]">{name}</span>
              <span className="truncate text-xs opacity-75">
                Ask us anything
              </span>
            </span>
            <ChevronDownIcon aria-hidden className="size-4 opacity-75" />
          </div>

          <div className="flex min-h-[250px] flex-col gap-3 px-4 py-4">
            <AssistantBubble
              name={name}
              body={greeting}
              accent={accent}
              onAccent={onAccent}
            />
            {mode === "conversation" && (
              <>
                <div
                  className="max-w-[85%] self-end rounded-[10px] px-3 py-2 text-sm"
                  style={{ backgroundColor: accent, color: onAccent }}
                >
                  {SAMPLE_QUESTION}
                </div>
                <AssistantBubble
                  name={name}
                  body={SAMPLE_ANSWER}
                  accent={accent}
                  onAccent={onAccent}
                />
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t px-3 pt-3 pb-2">
            <div className="flex items-center gap-2 rounded-md border bg-secondary py-1.5 pr-1.5 pl-3">
              <span className="flex-1 text-muted-foreground text-sm">
                Write a message…
              </span>
              <span
                aria-hidden
                className="flex size-7 items-center justify-center rounded-md"
                style={{ backgroundColor: accent, color: onAccent }}
              >
                <SendIcon className="size-3.5" />
              </span>
            </div>
            <p className="text-center text-[11px] text-muted-foreground">
              Replies may come from an AI. Conversations are stored.
            </p>
          </div>
        </div>

        <span
          aria-hidden
          className="flex size-12 items-center justify-center rounded-full shadow-lg"
          style={{ backgroundColor: accent, color: onAccent }}
        >
          <MessageCircleIcon className="size-5" />
        </span>
      </div>
    </div>
  );
}

function AssistantBubble({
  name,
  body,
  accent,
  onAccent,
}: {
  name: string;
  body: string;
  accent: string;
  onAccent: string;
}) {
  return (
    <div className="flex max-w-[90%] items-end gap-2">
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-full font-semibold text-[11px]"
        style={{ backgroundColor: accent, color: onAccent }}
      >
        {name.charAt(0).toUpperCase()}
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
