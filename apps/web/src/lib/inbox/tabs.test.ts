import { conversationState } from "@askdesk/core";
import { describe, expect, it } from "vitest";
import {
  INBOX_TAB_ORDER,
  INBOX_TABS,
  parseTab,
  tabAfterReply,
  tabForState,
} from "./tabs";

describe("parseTab", () => {
  it("defaults to Waiting", () => {
    expect(parseTab(undefined)).toBe("waiting");
    expect(parseTab("")).toBe("waiting");
    expect(parseTab("WAITING")).toBe("waiting");
    expect(parseTab("bogus")).toBe("waiting");
  });
  it("accepts every tab", () => {
    for (const tab of INBOX_TAB_ORDER) expect(parseTab(tab)).toBe(tab);
  });
});

describe("tabForState", () => {
  it("maps each state to the tab that lists it", () => {
    expect(tabForState("waiting")).toBe("waiting");
    expect(tabForState("ai_answering")).toBe("open");
    expect(tabForState("human")).toBe("open");
    expect(tabForState("closed")).toBe("closed");
  });
  it("lands every state in a tab whose filter includes it", () => {
    for (const state of conversationState.options) {
      expect(INBOX_TABS[tabForState(state)].states).toContain(state);
    }
  });
});

describe("INBOX_TABS", () => {
  it("orders tabs Waiting, Open, Mine, Closed", () => {
    expect(INBOX_TAB_ORDER).toEqual(["waiting", "open", "mine", "closed"]);
  });
  it("lists the longest wait first in Waiting", () => {
    expect(INBOX_TABS.waiting).toMatchObject({
      states: ["waiting"],
      orderBy: "handed_off_at",
      direction: "asc",
      mine: false,
    });
  });
  it("Open covers AI answering and Human; Mine is Human for the viewer", () => {
    expect(INBOX_TABS.open.states).toEqual(["ai_answering", "human"]);
    expect(INBOX_TABS.mine).toMatchObject({ states: ["human"], mine: true });
    expect(INBOX_TABS.closed).toMatchObject({
      states: ["closed"],
      orderBy: "closed_at",
      direction: "desc",
    });
  });
  it("has empty-state copy for each tab", () => {
    for (const tab of INBOX_TAB_ORDER) {
      expect(INBOX_TABS[tab].empty.length).toBeGreaterThan(0);
    }
  });
});

describe("tabAfterReply", () => {
  it("stays in tabs that show Human Conversations", () => {
    expect(tabAfterReply("open")).toBe("open");
    expect(tabAfterReply("mine")).toBe("mine");
  });
  it("follows the Conversation to Open from other tabs", () => {
    expect(tabAfterReply("waiting")).toBe("open");
    expect(tabAfterReply("closed")).toBe("open");
  });
});
