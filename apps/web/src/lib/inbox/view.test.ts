import { describe, expect, it } from "vitest";
import { firstParam, inboxHref, previewPrefix, STATE_TEXT } from "./view";

describe("inboxHref", () => {
  it("omits the default tab", () => {
    expect(inboxHref("waiting")).toBe("/dashboard/inbox");
    expect(inboxHref("waiting", "abc")).toBe("/dashboard/inbox?c=abc");
  });
  it("keeps other tabs and the Conversation", () => {
    expect(inboxHref("closed", "abc")).toBe(
      "/dashboard/inbox?tab=closed&c=abc",
    );
    expect(inboxHref("mine")).toBe("/dashboard/inbox?tab=mine");
  });
});

describe("firstParam", () => {
  it("takes the first of repeated params", () => {
    expect(firstParam(["a", "b"])).toBe("a");
    expect(firstParam("a")).toBe("a");
    expect(firstParam(undefined)).toBeUndefined();
  });
});

describe("STATE_TEXT", () => {
  it("writes the Closed label in muted, never in its mark color", () => {
    expect(STATE_TEXT.closed).toBe("text-muted-foreground");
  });
});

describe("previewPrefix", () => {
  it("prefixes the viewer's own Conversation by id", () => {
    expect(previewPrefix("teammate", "t1", "t1")).toBe("You: ");
    expect(previewPrefix("teammate", "t2", "t1")).toBe("");
    expect(previewPrefix("teammate", null, "t1")).toBe("");
  });
  it("labels the Assistant and leaves Visitors bare", () => {
    expect(previewPrefix("assistant", "t1", "t1")).toBe("Assistant: ");
    expect(previewPrefix("visitor", "t1", "t1")).toBe("");
    expect(previewPrefix(null, "t1", "t1")).toBe("");
  });
});
