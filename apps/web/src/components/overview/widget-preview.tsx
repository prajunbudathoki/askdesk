"use client";

import { MessageCircleIcon, SendIcon } from "lucide-react";
import {
  AssistantBubble,
  Disclosure,
  VisitorBubble,
  WidgetHeader,
} from "@/components/widget/parts";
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
          <WidgetHeader name={name} accent={accent} onAccent={onAccent} />

          <div className="flex min-h-[250px] flex-col gap-3 px-4 py-4">
            <AssistantBubble
              name={name}
              body={greeting}
              accent={accent}
              onAccent={onAccent}
            />
            {mode === "conversation" && (
              <>
                <VisitorBubble accent={accent} onAccent={onAccent}>
                  {SAMPLE_QUESTION}
                </VisitorBubble>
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
            <Disclosure />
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
