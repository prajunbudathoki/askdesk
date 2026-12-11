import { describe, expect, it } from "vitest";
import {
  awaitingAssistant,
  latestTeammateMessageId,
  parseHostMessage,
} from "./client";
import type { VisitorConversation, VisitorMessage } from "./messages";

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

describe("awaitingAssistant", () => {
  const now = Date.parse("2026-12-11T12:00:00Z");
  const conversation = (
    state: VisitorConversation["state"],
    sender: VisitorMessage["sender"],
    agoMs = 1_000,
  ): VisitorConversation => ({
    id: "c1",
    state,
    createdAt: new Date(now - 60_000).toISOString(),
    messages: [
      {
        id: "m1",
        sender,
        body: "x",
        name: null,
        createdAt: new Date(now - agoMs).toISOString(),
      },
    ],
  });

  it("is the latest Visitor message while the Assistant should answer", () => {
    expect(
      awaitingAssistant([conversation("ai_answering", "visitor")], now),
    ).toBe("m1");
  });

  it("is null once anyone replied, after Handoff, or for stale messages", () => {
    expect(
      awaitingAssistant([conversation("ai_answering", "assistant")], now),
    ).toBeNull();
    expect(
      awaitingAssistant([conversation("waiting", "visitor")], now),
    ).toBeNull();
    expect(
      awaitingAssistant(
        [conversation("ai_answering", "visitor", 5 * 60_000)],
        now,
      ),
    ).toBeNull();
    expect(awaitingAssistant([], now)).toBeNull();
  });
});
