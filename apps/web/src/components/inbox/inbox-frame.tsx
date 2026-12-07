"use client";

import { PanelRightIcon } from "lucide-react";
import type * as React from "react";
import { createContext, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";

type DetailsState = {
  open: boolean;
  toggle: () => void;
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
};

const DetailsContext = createContext<DetailsState | null>(null);

function useDetails() {
  const ctx = useContext(DetailsContext);
  if (!ctx) throw new Error("useDetails must be used inside <InboxFrame>");
  return ctx;
}

/** Holds whether the Visitor details pane is shown (desktop) or its Sheet (phone). */
export function InboxFrame({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <DetailsContext.Provider
      value={{
        open,
        toggle: () => setOpen((o) => !o),
        sheetOpen,
        setSheetOpen,
      }}
    >
      {children}
    </DetailsContext.Provider>
  );
}

export function DetailsToggle() {
  const { open, toggle, setSheetOpen } = useDetails();
  const isMobile = useIsMobile();
  const label = isMobile
    ? "Show Visitor details"
    : open
      ? "Hide Visitor details"
      : "Show Visitor details";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-pressed={isMobile ? undefined : open}
            onClick={() => (isMobile ? setSheetOpen(true) : toggle())}
          />
        }
      >
        <PanelRightIcon />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Right pane on md+; a Sheet on phones. `children` is the details content. */
export function DetailsPane({ children }: { children: React.ReactNode }) {
  const { open, sheetOpen, setSheetOpen } = useDetails();
  return (
    <>
      {open ? (
        <aside
          aria-label="Visitor details"
          className="hidden w-[300px] shrink-0 overflow-y-auto border-l md:block"
        >
          {children}
        </aside>
      ) : null}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="right"
          className="w-[300px] overflow-y-auto p-0 motion-reduce:transition-none"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Visitor details</SheetTitle>
            <SheetDescription>
              The Visitor and this Conversation.
            </SheetDescription>
          </SheetHeader>
          {children}
        </SheetContent>
      </Sheet>
    </>
  );
}
