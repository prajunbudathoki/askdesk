import { describe, expect, it } from "vitest";
import { dashboardPageTitle, isActiveRoute } from "./nav";

describe("isActiveRoute", () => {
  it("activates Overview only on /dashboard exactly", () => {
    expect(isActiveRoute("/dashboard", "/dashboard")).toBe(true);
    expect(isActiveRoute("/dashboard/", "/dashboard")).toBe(true);
    expect(isActiveRoute("/dashboard/inbox", "/dashboard")).toBe(false);
    expect(isActiveRoute("/dashboards", "/dashboard")).toBe(false);
  });

  it("activates Inbox on /dashboard/inbox and its subpaths", () => {
    expect(isActiveRoute("/dashboard/inbox", "/dashboard/inbox")).toBe(true);
    expect(isActiveRoute("/dashboard/inbox/", "/dashboard/inbox")).toBe(true);
    expect(isActiveRoute("/dashboard/inbox/abc", "/dashboard/inbox")).toBe(
      true,
    );
    expect(isActiveRoute("/dashboard/inboxes", "/dashboard/inbox")).toBe(false);
    expect(isActiveRoute("/dashboard", "/dashboard/inbox")).toBe(false);
  });

  it("ignores query and hash, and handles null", () => {
    expect(isActiveRoute("/dashboard?x=1", "/dashboard")).toBe(true);
    expect(isActiveRoute("/dashboard/inbox#a", "/dashboard/inbox")).toBe(true);
    expect(isActiveRoute(null, "/dashboard")).toBe(false);
  });
});

describe("dashboardPageTitle", () => {
  it.each([
    ["/dashboard", "Overview"],
    ["/dashboard/inbox", "Inbox"],
    ["/dashboard/inbox/123", "Inbox"],
    ["/dashboard/documents", "Documents"],
    ["/dashboard/settings", "Settings"],
    ["/dashboard/unknown", "Overview"],
    [null, "Overview"],
  ])("%j → %s", (path, title) => {
    expect(dashboardPageTitle(path)).toBe(title);
  });
});
