import { describe, expect, it } from "vitest";
import { type ConversationState, canMoveTo, conversationState } from "./index";

describe("canMoveTo", () => {
  it.each([
    ["ai_answering", "waiting"],
    ["ai_answering", "human"],
    ["ai_answering", "closed"],
    ["waiting", "human"],
    ["waiting", "closed"],
    ["human", "closed"],
  ] as const)("%s → %s is allowed", (from, to) => {
    expect(canMoveTo(from, to)).toBe(true);
  });

  it("never moves backwards or stays put", () => {
    const states = conversationState.options;
    for (const from of states) {
      for (const to of states) {
        const forward = states.indexOf(to) > states.indexOf(from);
        expect(canMoveTo(from as ConversationState, to)).toBe(forward);
      }
    }
    expect(canMoveTo("closed", "human")).toBe(false);
    expect(canMoveTo("human", "ai_answering")).toBe(false);
  });
});
