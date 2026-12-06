"use client";

import { isAuthError } from "@neon/auth/next";
import { EllipsisVerticalIcon, LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth/client";
import { getInitials } from "@/lib/dashboard/initials";
import type { DashboardTeammate } from "./types";

function TeammateAvatar({ teammate }: { teammate: DashboardTeammate }) {
  return (
    <Avatar className="size-8 rounded-lg after:rounded-lg">
      {teammate.image ? (
        <AvatarImage
          src={teammate.image}
          alt=""
          className="rounded-lg"
          referrerPolicy="no-referrer"
        />
      ) : null}
      <AvatarFallback className="rounded-lg text-xs font-medium text-foreground">
        {getInitials(teammate.name, teammate.email)}
      </AvatarFallback>
    </Avatar>
  );
}

function TeammateLabel({ teammate }: { teammate: DashboardTeammate }) {
  return (
    <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
      <span className="truncate font-medium text-foreground">
        {teammate.name || teammate.email}
      </span>
      <span className="truncate text-xs text-muted-foreground">
        {teammate.email}
      </span>
    </div>
  );
}

export function NavUser({ teammate }: { teammate: DashboardTeammate }) {
  const { isMobile } = useSidebar();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function logOut() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await authClient.signOut();
      router.replace("/");
      router.refresh();
    } catch (err) {
      inFlight.current = false;
      setPending(false);
      setError(
        isAuthError(err) && err.status === 429
          ? "Too many attempts, try again shortly."
          : "Couldn't log out. Please try again.",
      );
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="aria-expanded:bg-sidebar-accent"
              />
            }
          >
            <TeammateAvatar teammate={teammate} />
            <TeammateLabel teammate={teammate} />
            <EllipsisVerticalIcon className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--anchor-width) min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <TeammateAvatar teammate={teammate} />
                  <TeammateLabel teammate={teammate} />
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              closeOnClick={false}
              disabled={pending}
              onClick={logOut}
            >
              <LogOutIcon />
              {pending ? "Logging out…" : "Log out"}
            </DropdownMenuItem>
            {error ? (
              <p role="alert" className="px-1.5 py-1 text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
