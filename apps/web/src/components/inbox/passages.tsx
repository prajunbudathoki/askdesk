"use client";

import type { MessageSource } from "@askdesk/core";
import { ChevronRightIcon } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

/** Passages the Assistant used for one message. */
export function Passages({ sources }: { sources: MessageSource[] }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="group/passages flex items-center gap-1 rounded text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRightIcon className="size-3.5 transition-transform group-data-panel-open/passages:rotate-90 motion-reduce:transition-none" />
        {sources.length === 1
          ? "1 Passage used"
          : `${sources.length} Passages used`}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-2 flex flex-col gap-2">
          {sources.map((s, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: snapshot list never reorders
            <li key={i} className="rounded-md border bg-card p-2.5 text-xs">
              <p className="flex items-center gap-2 font-medium">
                <span className="min-w-0 truncate">{s.documentName}</span>
                {s.deleted ? (
                  <span className="shrink-0 font-normal text-muted-foreground">
                    source deleted
                  </span>
                ) : null}
              </p>
              <p className="mt-1 break-words whitespace-pre-wrap text-muted-foreground">
                {s.excerpt}
              </p>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
