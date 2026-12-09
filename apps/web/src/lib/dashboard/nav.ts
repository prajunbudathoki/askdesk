export const DASHBOARD_NAV = [
  { title: "Overview", href: "/dashboard", exact: true },
  { title: "Inbox", href: "/dashboard/inbox", exact: false },
  { title: "Documents", href: "/dashboard/documents", exact: false },
  { title: "Settings", href: "/dashboard/settings", exact: false },
] as const;

export type DashboardNavHref = (typeof DASHBOARD_NAV)[number]["href"];

function trimTrailingSlash(path: string) {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/**
 * Whether the sidebar link `href` is the current route. Overview is active only
 * on `/dashboard` itself; every other link also covers its subpaths.
 */
export function isActiveRoute(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const path = trimTrailingSlash(pathname.split(/[?#]/)[0] ?? "");
  const target = trimTrailingSlash(href);
  const item = DASHBOARD_NAV.find((i) => i.href === target);
  if (item?.exact ?? target === "/dashboard") return path === target;
  return path === target || path.startsWith(`${target}/`);
}

/** Title shown in the dashboard header for `pathname`. */
export function dashboardPageTitle(pathname: string | null): string {
  const match = DASHBOARD_NAV.find((i) => isActiveRoute(pathname, i.href));
  return match?.title ?? "Overview";
}
