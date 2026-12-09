import { describe, expect, it } from "vitest";
import { hasBearer } from "./auth";

describe("hasBearer", () => {
  it("accepts the exact secret", () => {
    expect(hasBearer("Bearer s3cret", "s3cret")).toBe(true);
    expect(hasBearer("bearer s3cret", "s3cret")).toBe(true);
  });

  it("rejects wrong, missing or unconfigured secrets", () => {
    expect(hasBearer("Bearer nope", "s3cret")).toBe(false);
    expect(hasBearer("s3cret", "s3cret")).toBe(false);
    expect(hasBearer(null, "s3cret")).toBe(false);
    expect(hasBearer("Bearer ", "")).toBe(false);
    expect(hasBearer("Bearer x", undefined)).toBe(false);
  });
});
