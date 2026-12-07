"use client";

import { usePathname } from "next/navigation";
import type * as React from "react";
import { useState } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { isActiveRoute } from "@/lib/dashboard/nav";

const COOKIE = "sidebar_state";

/**
 * The Inbox needs room for three panes, so it opens with the sidebar on the
 * icon rail; other pages use the Teammate's saved choice (`sidebar_state`).
 * Toggling on the Inbox lasts until you leave it and never overwrites the
 * saved choice.
 */
export function DashboardSidebarProvider({
  defaultOpen,
  ...props
}: Omit<
  React.ComponentProps<typeof SidebarProvider>,
  "open" | "onOpenChange"
>) {
  const pathname = usePathname();
  const onInbox = isActiveRoute(pathname, "/dashboard/inbox");
  const [savedOpen, setSavedOpen] = useState(defaultOpen ?? true);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [wasOnInbox, setWasOnInbox] = useState(onInbox);

  // Entering the Inbox starts collapsed again (state reset during render).
  if (onInbox !== wasOnInbox) {
    setWasOnInbox(onInbox);
    if (onInbox) setInboxOpen(false);
  }

  function onOpenChange(open: boolean) {
    if (!onInbox) {
      setSavedOpen(open);
      return;
    }
    setInboxOpen(open);
    // SidebarProvider writes the cookie right after this call; put the saved
    // choice back so the Inbox toggle doesn't leak into other pages.
    queueMicrotask(() => {
      // biome-ignore lint/suspicious/noDocumentCookie: same cookie SidebarProvider writes
      document.cookie = `${COOKIE}=${savedOpen}; path=/; max-age=${60 * 60 * 24 * 7}`;
    });
  }

  return (
    <SidebarProvider
      {...props}
      open={onInbox ? inboxOpen : savedOpen}
      onOpenChange={onOpenChange}
    />
  );
}
