import { describe, expect, it } from "vitest";
import { latestTeammateMessageId, parseHostMessage } from "./client";
import type { VisitorConversation } from "./messages";

const conversation = (
  id: string,
  senders: VisitorConversation["messages"][number]["sender"][],
): VisitorConversation => ({
  id,
  state: "waiting",
  createdAt: "2026-12-09T00:00:00.000Z",
  messages: senders.map((sender, i) => ({
    id: `${id}-${i}`,
    sender,
    body: "x",
    name: null,
    createdAt: "2026-12-09T00:00:00.000Z",
  })),
});

describe("latestTeammateMessageId", () => {
  it("finds the newest Teammate message, newest Conversation first", () => {
    expect(
      latestTeammateMessageId([
        conversation("b", ["visitor", "teammate", "visitor"]),
        conversation("a", ["teammate"]),
      ]),
    ).toBe("b-1");
    expect(latestTeammateMessageId([conversation("a", ["visitor"])])).toBe(
      null,
    );
  });
});

describe("parseHostMessage", () => {
  it("accepts the loader's message and ignores anything else", () => {
    expect(
      parseHostMessage({
        type: "askdesk:host",
        mobile: true,
        url: "https://a",
      }),
    ).toEqual({
      type: "askdesk:host",
      mobile: true,
      url: "https://a",
      title: undefined,
    });
    expect(parseHostMessage({ type: "other" })).toBeNull();
    expect(parseHostMessage("askdesk:host")).toBeNull();
    expect(parseHostMessage(null)).toBeNull();
  });
});
