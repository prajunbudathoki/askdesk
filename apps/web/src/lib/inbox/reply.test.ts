import { describe, expect, it } from "vitest";
import { conversationIdSchema, REPLY_MAX, replyInputSchema } from "./reply";

const id = "3f1c2a9e-8b7d-4c6e-9f0a-1b2c3d4e5f60";

describe("replyInputSchema", () => {
  it("accepts and trims a reply", () => {
    const r = replyInputSchema.safeParse({ conversationId: id, body: "  hi " });
    expect(r.success && r.data.body).toBe("hi");
  });
  it("rejects blank replies", () => {
    for (const body of ["", "   ", "\n\t"]) {
      const r = replyInputSchema.safeParse({ conversationId: id, body });
      expect(r.success).toBe(false);
      expect(r.error?.issues[0]?.message).toBe("Write a reply.");
    }
  });
  it("rejects replies over the limit", () => {
    expect(
      replyInputSchema.safeParse({
        conversationId: id,
        body: "a".repeat(REPLY_MAX),
      }).success,
    ).toBe(true);
    expect(
      replyInputSchema.safeParse({
        conversationId: id,
        body: "a".repeat(REPLY_MAX + 1),
      }).success,
    ).toBe(false);
  });
  it("rejects a non-uuid Conversation id", () => {
    const r = replyInputSchema.safeParse({ conversationId: "1", body: "hi" });
    expect(r.success).toBe(false);
  });
});

describe("conversationIdSchema", () => {
  it("accepts uuids only", () => {
    expect(conversationIdSchema.safeParse(id).success).toBe(true);
    expect(conversationIdSchema.safeParse("x' or 1=1").success).toBe(false);
    expect(conversationIdSchema.safeParse(42).success).toBe(false);
  });
});
