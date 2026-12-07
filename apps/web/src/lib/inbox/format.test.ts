import { describe, expect, it } from "vitest";
import { formatDuration, relativeTime, visitorLabel } from "./format";

describe("visitorLabel", () => {
  it("formats the generated label", () => {
    expect(visitorLabel(4821)).toBe("Visitor 4821");
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-06-15T12:00:00Z");
  const ago = (s: number) => new Date(now.getTime() - s * 1000);

  it("handles boundaries", () => {
    expect(relativeTime(ago(0), now)).toBe("now");
    expect(relativeTime(ago(59), now)).toBe("now");
    expect(relativeTime(ago(60), now)).toBe("1m");
    expect(relativeTime(ago(3599), now)).toBe("59m");
    expect(relativeTime(ago(3600), now)).toBe("1h");
    expect(relativeTime(ago(86399), now)).toBe("23h");
    expect(relativeTime(ago(86400), now)).toBe("1d");
    expect(relativeTime(ago(7 * 86400 - 1), now)).toBe("6d");
  });
  it("treats future dates as now", () => {
    expect(relativeTime(ago(-120), now)).toBe("now");
  });
  it("falls back to a date after a week, with year when different", () => {
    expect(relativeTime(new Date("2026-03-04T12:00:00Z"), now)).toBe("Mar 4");
    expect(relativeTime(new Date("2025-03-04T12:00:00Z"), now)).toBe(
      "Mar 4, 2025",
    );
  });
});

describe("formatDuration", () => {
  it("formats each unit", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(-5)).toBe("0s");
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(60)).toBe("1m");
    expect(formatDuration(252)).toBe("4m 12s");
    expect(formatDuration(3600)).toBe("1h");
    expect(formatDuration(3900)).toBe("1h 5m");
    expect(formatDuration(86400)).toBe("1d");
    expect(formatDuration(2 * 86400 + 3 * 3600)).toBe("2d 3h");
  });
});
