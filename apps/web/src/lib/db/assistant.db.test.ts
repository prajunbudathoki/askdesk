import {
  DAILY_ASSISTANT_REPLY_LIMIT,
  EMBEDDING,
  type MessageIntent,
} from "@askdesk/core";
import type { DB } from "@db/types";
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import type { TurnDeps } from "../assistant/run-turn";
import { COPY } from "../widget/runtime/messages";
import { replyAsTeammate } from "./queries/conversation-mutations";
import { searchPassages } from "./queries/passage-search";
import { withWorkspace } from "./with-workspace";

// Retrieval is faked in turn tests; this keeps Ollama out of the DB suite.
vi.mock("@askdesk/knowledge", () => ({
  embedQuery: vi.fn(),
  toVectorLiteral: vi.fn(),
}));
const { runAssistantTurn } = await import("../assistant/run-turn");

let system: Kysely<DB>;
const created: string[] = [];

beforeAll(() => {
  system = rawDb(process.env.SYSTEM_DATABASE_URL);
});
afterAll(async () => {
  await Promise.all(created.map((id) => dropFixture(system, id)));
  await system.destroy();
});

async function fixture(state: Parameters<typeof createFixture>[1]) {
  const f = await createFixture(system, state);
  created.push(f.workspaceId);
  return f;
}

/** A unit vector along axis `i` (synthetic 768-dim embedding). */
const axis = (i: number) => {
  const v = Array<number>(EMBEDDING.dimensions).fill(0);
  v[i] = 1;
  return `[${v.join(",")}]`;
};

async function addDocument(
  workspaceId: string,
  name: string,
  status: "ready" | "processing" = "ready",
) {
  const row = await system
    .insertInto("documents")
    .values({
      workspace_id: workspaceId,
      name,
      content_type: "text/markdown",
      size_bytes: 100,
      status,
      uploaded_by: "user-test",
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return row.id;
}

async function addPassage(
  workspaceId: string,
  documentId: string,
  position: number,
  content: string,
  embedding: string,
) {
  const row = await system
    .insertInto("passages")
    .values({
      workspace_id: workspaceId,
      document_id: documentId,
      position,
      content,
      embedding: sql<string>`${embedding}::vector`,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return row.id;
}

describe("searchPassages", () => {
  it("returns only this Workspace's Passages of ready Documents", async () => {
    const a = await fixture("ai_answering");
    const b = await fixture("ai_answering");
    const aReady = await addDocument(a.workspaceId, "Refunds.md");
    const aProcessing = await addDocument(
      a.workspaceId,
      "Draft.md",
      "processing",
    );
    const bReady = await addDocument(b.workspaceId, "Refunds.md");
    const mine = await addPassage(
      a.workspaceId,
      aReady,
      0,
      "Refunds are issued within 30 days.",
      axis(0),
    );
    const other = await addPassage(
      a.workspaceId,
      aReady,
      1,
      "Shipping takes a week.",
      axis(5),
    );
    await addPassage(
      a.workspaceId,
      aProcessing,
      0,
      "Refunds draft text.",
      axis(0),
    );
    await addPassage(
      b.workspaceId,
      bReady,
      0,
      "Refunds are issued within 30 days.",
      axis(0),
    );

    const query = { embedding: axis(0), text: "refunds", limit: 20 };
    const hits = await withWorkspace(a.workspaceId, (db) =>
      searchPassages(db, a.workspaceId, query),
    );
    expect(hits.vector.map((h) => h.id)).toEqual([mine, other]);
    expect(hits.vector[0]?.similarity).toBeCloseTo(1);
    expect(hits.vector[1]?.similarity).toBeCloseTo(0);
    expect(hits.vector[0]?.documentName).toBe("Refunds.md");
    expect(hits.text.map((h) => h.id)).toEqual([mine]);

    // Asking for B's Passages from inside A's scope finds nothing (RLS).
    const crossed = await withWorkspace(a.workspaceId, (db) =>
      searchPassages(db, b.workspaceId, query),
    );
    expect(crossed).toEqual({ vector: [], text: [] });
  });
});

const usage = { model: "gemini-test", inputTokens: 50, outputTokens: 5 };
const classifyAs =
  (intent: MessageIntent): TurnDeps["classify"] =>
  async () => ({ ...usage, data: { intent, language: "en", reply: null } });

function deps(over: Partial<TurnDeps> = {}): TurnDeps {
  return {
    classify: classifyAs("support_question"),
    retrieve: async () => [],
    answer: async () => {
      throw new Error("not expected");
    },
    now: () => 0,
    ...over,
  };
}

async function state(conversationId: string) {
  const row = await system
    .selectFrom("conversations")
    .select(["state", "handed_off_at"])
    .where("id", "=", conversationId)
    .executeTakeFirstOrThrow();
  return row;
}

async function messages(conversationId: string) {
  return system
    .selectFrom("messages")
    .select(["id", "sender", "body", "sources"])
    .where("conversation_id", "=", conversationId)
    .orderBy("created_at")
    .orderBy("id")
    .execute();
}

async function turns(conversationId: string) {
  return system
    .selectFrom("assistant_turns")
    .selectAll()
    .where("conversation_id", "=", conversationId)
    .execute();
}

const turnFor = (f: Awaited<ReturnType<typeof fixture>>) => ({
  workspaceId: f.workspaceId,
  conversationId: f.conversationId,
  visitorMessageId: f.messageId,
});

describe("runAssistantTurn", () => {
  it("answers from Passages: Assistant message with sources, turn row", async () => {
    const f = await fixture("ai_answering");
    const doc = await addDocument(f.workspaceId, "Pricing.md");
    const passageId = await addPassage(
      f.workspaceId,
      doc,
      0,
      "Pro is $20 a month.",
      axis(1),
    );
    const result = await runAssistantTurn(
      turnFor(f),
      deps({
        retrieve: async () => [
          {
            id: passageId,
            documentName: "Pricing.md",
            heading: null,
            content: "Pro is $20 a month.",
            score: 1,
          },
        ],
        answer: async () => ({
          ...usage,
          data: { answerable: true, answer: "Pro is $20.", passageIds: ["p1"] },
        }),
      }),
    );
    expect(result).toMatchObject({ outcome: "answered", spoke: true });

    expect((await state(f.conversationId)).state).toBe("ai_answering");
    const thread = await messages(f.conversationId);
    expect(thread.map((m) => [m.sender, m.body])).toEqual([
      ["visitor", "Hello?"],
      ["assistant", "Pro is $20."],
    ]);
    expect(thread[1]?.sources).toEqual([
      { documentName: "Pricing.md", excerpt: "Pro is $20 a month." },
    ]);

    const [turn] = await turns(f.conversationId);
    expect(turn).toMatchObject({
      workspace_id: f.workspaceId,
      visitor_message_id: f.messageId,
      reply_message_id: thread[1]?.id,
      intent: "support_question",
      language: "en",
      outcome: "answered",
      passage_ids: [passageId],
      model: "gemini-test+gemini-test",
      prompt_version: "classify@1+answer@1",
      input_tokens: 100,
      output_tokens: 10,
      error: null,
    });

    // Re-running for the same message is a no-op: it's no longer the newest.
    expect(await runAssistantTurn(turnFor(f), deps())).toBeNull();
    expect(await turns(f.conversationId)).toHaveLength(1);
  });

  it.each([
    ["handoff_no_documents", deps()],
    ["handoff_requested", deps({ classify: classifyAs("human_request") })],
  ] as const)(
    "hands off (%s): Waiting, both lines, turn row",
    async (outcome, d) => {
      const f = await fixture("ai_answering");
      const result = await runAssistantTurn(turnFor(f), d);
      expect(result).toMatchObject({ outcome, spoke: true });

      const row = await state(f.conversationId);
      expect(row.state).toBe("waiting");
      expect(row.handed_off_at).toBeInstanceOf(Date);
      const thread = await messages(f.conversationId);
      expect(thread.map((m) => [m.sender, m.body])).toEqual([
        ["visitor", "Hello?"],
        ["system", COPY.handoffSystem],
        ["assistant", COPY.handoffAssistant],
      ]);
      const [turn] = await turns(f.conversationId);
      expect(turn).toMatchObject({
        outcome,
        reply_message_id: thread[2]?.id,
        error: null,
      });
    },
  );

  it("hands off on a model error and records it without Visitor text", async () => {
    const f = await fixture("ai_answering");
    vi.stubEnv("GEMINI_API_KEY", "");
    try {
      // The real classifier, with no key configured.
      const { defaultTurnDeps } = await import("../assistant/run-turn");
      const result = await runAssistantTurn(turnFor(f), defaultTurnDeps);
      expect(result).toMatchObject({ outcome: "error", spoke: true });
    } finally {
      vi.unstubAllEnvs();
    }
    expect((await state(f.conversationId)).state).toBe("waiting");
    const [turn] = await turns(f.conversationId);
    expect(turn).toMatchObject({
      outcome: "error",
      error: "Gemini isn't configured",
      intent: null,
      model: null,
    });
    expect(turn?.reply_message_id).not.toBeNull();
  });

  it("hands off at the daily limit without calling a model", async () => {
    const f = await fixture("ai_answering");
    await sql`
      insert into assistant_turns (workspace_id, conversation_id, visitor_message_id, outcome)
      select ${f.workspaceId}, ${f.conversationId}::uuid, ${f.messageId}::uuid, 'answered'
      from generate_series(1, ${DAILY_ASSISTANT_REPLY_LIMIT})
    `.execute(system);
    const classify = vi.fn();
    const result = await runAssistantTurn(turnFor(f), deps({ classify }));
    expect(result?.outcome).toBe("handoff_limit");
    expect(classify).not.toHaveBeenCalled();
    expect((await state(f.conversationId)).state).toBe("waiting");
  });

  it("drops the reply when a Teammate took over mid-turn, still recording the turn", async () => {
    const f = await fixture("ai_answering");
    const result = await runAssistantTurn(
      turnFor(f),
      deps({
        classify: async () => {
          await withWorkspace(f.workspaceId, (db) =>
            replyAsTeammate(db, {
              conversationId: f.conversationId,
              teammate: { id: "teammate-1", name: "Alex Kim" },
              body: "Hi, I've got this.",
            }),
          );
          return {
            ...usage,
            data: { intent: "small_talk", language: "en", reply: "Hello!" },
          };
        },
      }),
    );
    expect(result).toEqual({
      outcome: "small_talk",
      spoke: false,
      replyMessageId: null,
    });
    expect((await state(f.conversationId)).state).toBe("human");
    const thread = await messages(f.conversationId);
    expect(thread.map((m) => m.sender)).toEqual([
      "visitor",
      "system",
      "teammate",
    ]);
    const [turn] = await turns(f.conversationId);
    expect(turn).toMatchObject({
      outcome: "small_talk",
      reply_message_id: null,
      error: "Dropped: Conversation is human",
    });
  });

  it("stays quiet in Waiting", async () => {
    const f = await fixture("waiting");
    expect(await runAssistantTurn(turnFor(f), deps())).toBeNull();
    expect(await turns(f.conversationId)).toEqual([]);
  });
});
