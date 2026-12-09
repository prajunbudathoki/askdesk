"use client";

import {
  FileTextIcon,
  InboxIcon,
  LayoutDashboardIcon,
  SettingsIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  DASHBOARD_NAV,
  type DashboardNavHref,
  isActiveRoute,
} from "@/lib/dashboard/nav";

const ICONS: Record<DashboardNavHref, React.ReactNode> = {
  "/dashboard": <LayoutDashboardIcon />,
  "/dashboard/inbox": <InboxIcon />,
  "/dashboard/documents": <FileTextIcon />,
  "/dashboard/settings": <SettingsIcon />,
};

export function NavMain() {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <nav aria-label="Primary">
          <SidebarMenu>
            {DASHBOARD_NAV.map((item) => {
              const active = isActiveRoute(pathname, item.href);
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={active}
                    render={
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => {
                          if (isMobile) setOpenMobile(false);
                        }}
                      />
                    }
                  >
                    {ICONS[item.href]}
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </nav>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
