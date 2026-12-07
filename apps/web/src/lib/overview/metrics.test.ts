import { describe, expect, it } from "vitest";
import { aiResolvedShare, formatShare, median } from "./metrics";

describe("aiResolvedShare", () => {
  it("is null with nothing closed", () => {
    expect(aiResolvedShare(0, 0)).toBeNull();
    expect(aiResolvedShare(-1, 0)).toBeNull();
  });
  it("divides and clamps", () => {
    expect(aiResolvedShare(4, 3)).toBe(0.75);
    expect(aiResolvedShare(4, 0)).toBe(0);
    expect(aiResolvedShare(2, 5)).toBe(1);
    expect(aiResolvedShare(2, -1)).toBe(0);
  });
});

describe("median", () => {
  it("handles empty, odd, even and unsorted input", () => {
    expect(median([])).toBeNull();
    expect(median([7])).toBe(7);
    expect(median([9, 1, 5])).toBe(5);
    expect(median([10, 2, 4, 8])).toBe(6);
  });
  it("does not mutate the input", () => {
    const xs = [3, 1, 2];
    median(xs);
    expect(xs).toEqual([3, 1, 2]);
  });
});

describe("formatShare", () => {
  it("rounds to whole percent", () => {
    expect(formatShare(0)).toBe("0%");
    expect(formatShare(1)).toBe("100%");
    expect(formatShare(0.834)).toBe("83%");
    expect(formatShare(0.835)).toBe("84%");
    expect(formatShare(2 / 3)).toBe("67%");
  });
});
