import { describe, expect, it } from "vitest";
import {
  classifyCreateWorkspaceError,
  workspaceNameSchema,
  workspaceSlug,
} from "./schema";

describe("workspaceNameSchema", () => {
  it("trims and accepts 1–60 characters", () => {
    expect(workspaceNameSchema.parse("  Northwind Support  ")).toBe(
      "Northwind Support",
    );
    expect(workspaceNameSchema.parse("a".repeat(60))).toHaveLength(60);
  });

  it.each([
    ["", "Enter a Workspace name."],
    ["    ", "Enter a Workspace name."],
    ["a".repeat(61), "Use 60 characters or fewer."],
  ])("rejects %j", (value, message) => {
    const result = workspaceNameSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });

  it("rejects non-strings (missing form field)", () => {
    expect(workspaceNameSchema.safeParse(null).success).toBe(false);
  });
});

describe("workspaceSlug", () => {
  it.each([
    ["Northwind Support", "ab12", "northwind-support-ab12"],
    ["  Café  Déjà Vu! ", "x9", "cafe-deja-vu-x9"],
    ["---", "k1", "workspace-k1"],
    ["日本語", "k2", "workspace-k2"],
    ["Northwind", "AB-12", "northwind-ab12"],
    ["Northwind", "", "northwind"],
  ])("%j + %j → %s", (name, suffix, expected) => {
    expect(workspaceSlug(name, suffix)).toBe(expected);
  });

  it("caps the name part at 40 characters without a trailing dash", () => {
    const slug = workspaceSlug(`${"a".repeat(39)} bbbb`, "z");
    expect(slug).toBe(`${"a".repeat(39)}-z`);
    expect(workspaceSlug("x".repeat(80), "z")).toBe(`${"x".repeat(40)}-z`);
  });
});

describe("classifyCreateWorkspaceError", () => {
  it.each([
    [{ status: 429, message: "Too many requests" }, "rate-limited"],
    [
      {
        status: 403,
        message: "YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS",
      },
      "already-has-workspace",
    ],
    [
      {
        status: 403,
        message: "You have reached the maximum number of organizations",
      },
      "already-has-workspace",
    ],
    [{ status: 400, message: "Organization already exists" }, "slug-taken"],
    [{ status: 400, message: "Slug is taken" }, "slug-taken"],
    [{ status: 500, message: "Internal Server Error" }, "unknown"],
    [{}, "unknown"],
  ] as const)("%j → %s", (error, expected) => {
    expect(classifyCreateWorkspaceError(error)).toBe(expected);
  });
});
