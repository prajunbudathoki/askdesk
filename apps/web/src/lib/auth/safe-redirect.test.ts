import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it("keeps same-origin paths with query", () => {
    expect(safeRedirectPath("/dashboard/inbox?a=1")).toBe(
      "/dashboard/inbox?a=1",
    );
  });
  it.each([
    "//evil.com",
    "https://evil.com",
    "/\\evil.com",
    "javascript:alert(1)",
    "/a\nb",
    "",
    "dashboard",
    "/auth/sign-in",
    "/.//evil.com",
    "/..//evil.com",
    "/a/..//evil.com",
    "/%2e//evil.com",
    "/%2e%2e//evil.com",
  ])("rejects %j", (v) => {
    expect(safeRedirectPath(v)).toBe("/dashboard");
  });
  it("handles null, arrays and custom fallback", () => {
    expect(safeRedirectPath(null)).toBe("/dashboard");
    expect(safeRedirectPath(["/x", "//y"])).toBe("/x");
    expect(safeRedirectPath("//x", "/")).toBe("/");
  });
});
