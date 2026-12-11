import { DAILY_ASSISTANT_REPLY_LIMIT } from "@askdesk/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnContext } from "@/lib/db/queries/assistant-turns";
import { AssistantError } from "./errors";
import type { RetrievedPassage } from "./retrieve";
import type { TurnDeps } from "./run-turn";

vi.mock("@askdesk/knowledge", () => ({
  embedQuery: vi.fn(),
  toVectorLiteral: vi.fn(),
}));
vi.mock("@/lib/db/with-workspace", () => ({
  withWorkspace: (_wid: string, fn: (db: unknown) => unknown) => fn({}),
}));
const db = vi.hoisted(() => ({
  context: null as TurnContext | null,
  commits: [] as unknown[],
}));
vi.mock("@/lib/db/queries/assistant-turns", () => ({
  loadTurnContext: async () => db.context,
  commitTurn: async (_db: unknown, input: unknown) => {
    db.commits.push(input);
    return { spoke: true, replyMessageId: "reply-1" };
  },
}));

const { runAssistantTurn } = await import("./run-turn");

const input = { workspaceId: "w", conversationId: "c", visitorMessageId: "m1" };
const passage: RetrievedPassage = {
  id: "passage-uuid",
  documentName: "Pricing.md",
  heading: null,
  content: "Pro is $20 a month.",
  score: 1,
};
const usage = { model: "gemini-test", inputTokens: 100, outputTokens: 10 };

function context(over: Partial<TurnContext> = {}): TurnContext {
  return {
    state: "ai_answering",
    messages: [{ sender: "visitor", body: "How much is Pro?" }],
    latestMessageId: "m1",
    repliesToday: 0,
    hasReadyDocuments: true,
    ...over,
  };
}

function deps(over: Partial<TurnDeps> = {}): TurnDeps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    classify: async () => {
      calls.push("classify");
      return {
        ...usage,
        data: { intent: "support_question", language: "en", reply: null },
      };
    },
    retrieve: async () => {
      calls.push("retrieve");
      return [passage];
    },
    answer: async () => {
      calls.push("answer");
      return {
        ...usage,
        data: { answerable: true, answer: "It's $20.", passageIds: ["p1"] },
      };
    },
    now: () => 0,
    ...over,
  };
}

const classifyAs =
  (
    intent: "small_talk" | "off_topic" | "human_request",
    reply: string | null = null,
  ): TurnDeps["classify"] =>
  async () => ({ ...usage, data: { intent, language: "fr", reply } });

// biome-ignore lint/suspicious/noExplicitAny: test inspection of the commit payload
const lastCommit = () => db.commits.at(-1) as any;

beforeEach(() => {
  db.context = context();
  db.commits = [];
});

describe("runAssistantTurn routing", () => {
  it("answers a support question from Passages, with sources and passage ids", async () => {
    const d = deps();
    const result = await runAssistantTurn(input, d);
    expect(result).toEqual({
      outcome: "answered",
      spoke: true,
      replyMessageId: "reply-1",
    });
    expect(d.calls).toEqual(["classify", "retrieve", "answer"]);
    expect(lastCommit().action).toEqual({
      kind: "reply",
      body: "It's $20.",
      sources: [{ documentName: "Pricing.md", excerpt: "Pro is $20 a month." }],
    });
    expect(lastCommit().record).toMatchObject({
      visitorMessageId: "m1",
      intent: "support_question",
      language: "en",
      outcome: "answered",
      passageIds: ["passage-uuid"],
      model: "gemini-test+gemini-test",
      promptVersion: "classify@1+answer@1",
      inputTokens: 200,
      outputTokens: 20,
      error: null,
    });
  });

  it.each([
    ["small_talk", "Bonjour !", "small_talk"],
    ["off_topic", "Je ne peux aider qu'avec notre produit.", "declined"],
  ] as const)(
    "%s replies with the classifier's line, no retrieval",
    async (intent, reply, outcome) => {
      const d = deps({ classify: classifyAs(intent, reply) });
      const result = await runAssistantTurn(input, d);
      expect(result?.outcome).toBe(outcome);
      expect(d.calls).toEqual([]);
      expect(lastCommit().action).toEqual({ kind: "reply", body: reply });
      expect(lastCommit().record).toMatchObject({
        language: "fr",
        promptVersion: "classify@1",
      });
    },
  );

  it("hands off a human request", async () => {
    const d = deps({ classify: classifyAs("human_request") });
    expect((await runAssistantTurn(input, d))?.outcome).toBe(
      "handoff_requested",
    );
    expect(lastCommit().action).toEqual({ kind: "handoff" });
    expect(d.calls).toEqual([]);
  });

  it("hands off when the Workspace has no ready Documents, before retrieval", async () => {
    db.context = context({ hasReadyDocuments: false });
    const d = deps();
    expect((await runAssistantTurn(input, d))?.outcome).toBe(
      "handoff_no_documents",
    );
    expect(d.calls).toEqual(["classify"]);
  });

  it("hands off when nothing relevant is found", async () => {
    const d = deps({ retrieve: async () => [] });
    expect((await runAssistantTurn(input, d))?.outcome).toBe(
      "handoff_no_passages",
    );
    expect(lastCommit().action).toEqual({ kind: "handoff" });
  });

  it.each([
    { answerable: false, answer: "", passageIds: [] },
    { answerable: true, answer: "Made up", passageIds: ["p7"] },
  ])("hands off an answer that isn't grounded: %o", async (data) => {
    const d = deps({ answer: async () => ({ ...usage, data }) });
    expect((await runAssistantTurn(input, d))?.outcome).toBe(
      "handoff_no_passages",
    );
    expect(lastCommit().record.passageIds).toEqual([]);
  });

  it("checks the daily limit before any model call", async () => {
    db.context = context({ repliesToday: DAILY_ASSISTANT_REPLY_LIMIT });
    const classify = vi.fn();
    const result = await runAssistantTurn(input, deps({ classify }));
    expect(result?.outcome).toBe("handoff_limit");
    expect(classify).not.toHaveBeenCalled();
    expect(lastCommit().record).toMatchObject({
      model: null,
      promptVersion: null,
      inputTokens: null,
    });
  });
});

describe("runAssistantTurn errors", () => {
  it.each([
    [
      new AssistantError("not_configured", "Gemini isn't configured"),
      "Gemini isn't configured",
    ],
    [
      new AssistantError("rate_limited", "Gemini rate limit (429)"),
      "Gemini rate limit (429)",
    ],
    [
      Object.assign(new Error("ECONNREFUSED"), {
        name: "EmbeddingUnavailableError",
      }),
      "Embeddings unavailable",
    ],
    [new Error("visitor said: my password is hunter2"), "Unexpected error"],
  ])("hands off with outcome error: %s", async (thrown, message) => {
    const d = deps({
      retrieve: async () => {
        throw thrown;
      },
    });
    const result = await runAssistantTurn(input, d);
    expect(result?.outcome).toBe("error");
    expect(lastCommit().action).toEqual({ kind: "handoff" });
    // What was learned before the failure is still recorded.
    expect(lastCommit().record).toMatchObject({
      error: message,
      intent: "support_question",
      promptVersion: "classify@1",
    });
  });

  it("records a classifier failure with no intent", async () => {
    const d = deps({
      classify: async () => {
        throw new AssistantError("not_configured", "Gemini isn't configured");
      },
    });
    expect((await runAssistantTurn(input, d))?.outcome).toBe("error");
    expect(lastCommit().record).toMatchObject({
      intent: null,
      model: null,
      error: "Gemini isn't configured",
    });
  });
});

describe("runAssistantTurn skips", () => {
  it.each([
    ["Waiting", { state: "waiting" as const }],
    ["Human", { state: "human" as const }],
    ["already answered or superseded", { latestMessageId: "newer" }],
  ])("does nothing when %s", async (_, over) => {
    db.context = context(over);
    const d = deps();
    expect(await runAssistantTurn(input, d)).toBeNull();
    expect(d.calls).toEqual([]);
    expect(db.commits).toEqual([]);
  });
});
