import { describe, expect, it } from "vitest";
import { durationDelta, helpfulShare, shareDelta } from "./deltas";

describe("shareDelta", () => {
  it("needs both weeks", () => {
    expect(shareDelta(0.5, null)).toBeNull();
    expect(shareDelta(null, 0.5)).toBeNull();
  });
  it("reports points, up is good", () => {
    expect(shareDelta(0.75, 0.5)).toEqual({
      text: "+25 pts vs last week",
      tone: "good",
    });
    expect(shareDelta(0.4, 0.5)).toEqual({
      text: "−10 pts vs last week",
      tone: "bad",
    });
    expect(shareDelta(0.5, 0.5)?.tone).toBe("flat");
  });
});

describe("durationDelta", () => {
  it("lower is better", () => {
    expect(durationDelta(60, 120)).toEqual({
      text: "50% faster than last week",
      tone: "good",
    });
    expect(durationDelta(180, 120)).toEqual({
      text: "50% slower than last week",
      tone: "bad",
    });
  });
  it("ignores tiny changes and missing data", () => {
    expect(durationDelta(101, 100)?.tone).toBe("flat");
    expect(durationDelta(10, 0)).toBeNull();
    expect(durationDelta(null, 10)).toBeNull();
  });
});

describe("helpfulShare", () => {
  it("is null without ratings", () => expect(helpfulShare(0, 0)).toBeNull());
  it("is up / total", () => expect(helpfulShare(3, 1)).toBe(0.75));
});
