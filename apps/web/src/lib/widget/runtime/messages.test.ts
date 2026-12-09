import { describe, expect, it } from "vitest";
import {
  COPY,
  firstName,
  MESSAGE_MAX,
  messageBodySchema,
  pageUrlForOrigin,
  redactSystemLine,
  sendMessageSchema,
} from "./messages";

describe("messageBodySchema", () => {
  it("trims and accepts up to 2,000 characters", () => {
    expect(messageBodySchema.parse("  hi  ")).toBe("hi");
    expect(messageBodySchema.parse("a".repeat(MESSAGE_MAX))).toHaveLength(
      MESSAGE_MAX,
    );
    expect(
      messageBodySchema.parse(` ${"a".repeat(MESSAGE_MAX)} `),
    ).toHaveLength(MESSAGE_MAX);
  });

  it("rejects empty, whitespace and too long", () => {
    for (const body of ["", "   \n ", "a".repeat(MESSAGE_MAX + 1)]) {
      expect(messageBodySchema.safeParse(body).success).toBe(false);
    }
    const tooLong = messageBodySchema.safeParse("a".repeat(MESSAGE_MAX + 1));
    expect(tooLong.error?.issues[0]?.message).toBe(COPY.tooLong);
  });

  it("rejects a non-string body", () => {
    expect(sendMessageSchema.safeParse({ body: 5 }).success).toBe(false);
  });

  it("only takes a uuid conversationId", () => {
    expect(
      sendMessageSchema.safeParse({ body: "x", conversationId: "1 or 1=1" })
        .success,
    ).toBe(false);
  });
});

describe("pageUrlForOrigin", () => {
  const origin = "https://shop.example.com";
  it("keeps a same-origin URL without the hash", () => {
    expect(pageUrlForOrigin("https://shop.example.com/p?q=1#x", origin)).toBe(
      "https://shop.example.com/p?q=1",
    );
  });
  it("drops another origin and garbage", () => {
    expect(pageUrlForOrigin("https://evil.com/", origin)).toBeNull();
    expect(pageUrlForOrigin("javascript:alert(1)", origin)).toBeNull();
    expect(pageUrlForOrigin("nope", origin)).toBeNull();
    expect(pageUrlForOrigin(undefined, origin)).toBeNull();
  });
  it("caps the length", () => {
    const long = `${origin}/${"a".repeat(5000)}`;
    expect(pageUrlForOrigin(long, origin)).toHaveLength(2000);
  });
});

describe("names", () => {
  it("shows first names only", () => {
    expect(firstName("Alex Kim")).toBe("Alex");
    expect(firstName("  ")).toBeNull();
    expect(redactSystemLine("Alex Kim took over", ["Alex Kim"])).toBe(
      "Alex took over",
    );
    expect(redactSystemLine("Closed by Sam", ["Sam"])).toBe("Closed by Sam");
  });
});
