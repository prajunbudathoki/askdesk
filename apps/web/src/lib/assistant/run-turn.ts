import "server-only";
import {
  type AssistantOutcome,
  answerPrompt,
  classifyPrompt,
  DAILY_ASSISTANT_REPLY_LIMIT,
  type MessageIntent,
  type PromptMessage,
} from "@askdesk/core";
import {
  commitTurn,
  loadTurnContext,
  type TurnAction,
  type TurnContext,
  type TurnRecord,
} from "@/lib/db/queries/assistant-turns";
import { withWorkspace } from "@/lib/db/with-workspace";
import {
  type AnswerOutput,
  generateAnswer,
  toSources,
  validateAnswer,
} from "./answer";
import { type Classification, classifyMessage } from "./classify";
import { describeTurnError } from "./errors";
import type { ModelResult } from "./gemini";
import { type RetrievedPassage, retrievePassages } from "./retrieve";

/** Upper bound for a whole turn; the widget shows "typing…" about this long. */
export const TURN_TIMEOUT_MS = 40_000;

/** The turn's side effects on the outside world; faked in tests. */
export type TurnDeps = {
  classify: (
    messages: readonly PromptMessage[],
    signal: AbortSignal,
  ) => Promise<ModelResult<Classification>>;
  retrieve: (
    workspaceId: string,
    question: string,
    signal: AbortSignal,
  ) => Promise<RetrievedPassage[]>;
  answer: (
    input: {
      messages: readonly PromptMessage[];
      passages: readonly RetrievedPassage[];
      language: string;
    },
    signal: AbortSignal,
  ) => Promise<ModelResult<AnswerOutput>>;
  now: () => number;
};

export const defaultTurnDeps: TurnDeps = {
  classify: (messages, signal) => classifyMessage(messages, { signal }),
  retrieve: retrievePassages,
  answer: (input, signal) => generateAnswer(input, { signal }),
  now: () => performance.now(),
};

export type TurnInput = {
  workspaceId: string;
  conversationId: string;
  /** The Visitor message this turn responds to. */
  visitorMessageId: string;
};

export type TurnResult = {
  outcome: AssistantOutcome;
  /** False when a Teammate (or another turn) moved the Conversation on first. */
  spoke: boolean;
  replyMessageId: string | null;
};

type Decision = {
  outcome: AssistantOutcome;
  action: TurnAction;
  passageIds?: string[];
  error?: string;
};

/** What the turn learned and spent, kept even when a later step fails. */
class TurnTrace {
  intent: MessageIntent | null = null;
  language: string | null = null;
  private models: string[] = [];
  private versions: string[] = [];
  private input = 0;
  private output = 0;

  record<T>(result: ModelResult<T>, version: string): T {
    this.models.push(result.model);
    this.versions.push(version);
    this.input += result.inputTokens;
    this.output += result.outputTokens;
    return result.data;
  }

  fields() {
    const called = this.models.length > 0;
    return {
      intent: this.intent,
      language: this.language,
      model: called ? this.models.join("+") : null,
      promptVersion: called ? this.versions.join("+") : null,
      inputTokens: called ? this.input : null,
      outputTokens: called ? this.output : null,
    };
  }
}

const handoff = (outcome: AssistantOutcome, error?: string): Decision => ({
  outcome,
  action: { kind: "handoff" },
  error,
});

/**
 * One Assistant turn for a stored Visitor message (PRD §5 Flow B, TECH-STACK
 * §8). Runs after the response (`after()`), so it never throws: any failure
 * hands off and is recorded. Model calls happen outside any transaction; the
 * reply and its `assistant_turns` row are written together at the end.
 *
 * Returns null when there's nothing to do: the Conversation isn't in AI
 * answering, or the message is no longer the newest (already answered, or a
 * newer Visitor message has its own turn coming).
 */
export async function runAssistantTurn(
  input: TurnInput,
  deps: TurnDeps = defaultTurnDeps,
): Promise<TurnResult | null> {
  const started = deps.now();
  const context = await withWorkspace(input.workspaceId, (db) =>
    loadTurnContext(db, input.workspaceId, input.conversationId),
  );
  if (
    context?.state !== "ai_answering" ||
    context.latestMessageId !== input.visitorMessageId
  )
    return null;

  const trace = new TurnTrace();
  const signal = AbortSignal.timeout(TURN_TIMEOUT_MS);
  let decision: Decision;
  try {
    decision = await decide(input.workspaceId, context, deps, trace, signal);
  } catch (error) {
    decision = handoff("error", describeTurnError(error));
  }

  const record: TurnRecord = {
    visitorMessageId: input.visitorMessageId,
    outcome: decision.outcome,
    passageIds: decision.passageIds ?? [],
    latencyMs: Math.max(0, Math.round(deps.now() - started)),
    error: decision.error ?? null,
    ...trace.fields(),
  };
  const committed = await withWorkspace(input.workspaceId, (db) =>
    commitTurn(db, {
      conversationId: input.conversationId,
      action: decision.action,
      record,
    }),
  );
  return { outcome: decision.outcome, ...committed };
}

/** The routing table: limits, then classify, then retrieve and answer. */
async function decide(
  workspaceId: string,
  context: TurnContext,
  deps: TurnDeps,
  trace: TurnTrace,
  signal: AbortSignal,
): Promise<Decision> {
  // PRD §6 Limits: checked before any model call.
  if (context.repliesToday >= DAILY_ASSISTANT_REPLY_LIMIT)
    return handoff("handoff_limit");

  const classification = trace.record(
    await deps.classify(context.messages, signal),
    classifyPrompt.version,
  );
  trace.intent = classification.intent;
  trace.language = classification.language;

  switch (classification.intent) {
    case "small_talk":
      return {
        outcome: "small_talk",
        action: { kind: "reply", body: classification.reply ?? "" },
      };
    case "off_topic":
      return {
        outcome: "declined",
        action: { kind: "reply", body: classification.reply ?? "" },
      };
    case "human_request":
      return handoff("handoff_requested");
    case "support_question":
      break;
  }

  if (!context.hasReadyDocuments) return handoff("handoff_no_documents");

  const question = context.messages.at(-1)?.body ?? "";
  const passages = await deps.retrieve(workspaceId, question, signal);
  if (passages.length === 0) return handoff("handoff_no_passages");

  const output = trace.record(
    await deps.answer(
      {
        messages: context.messages,
        passages,
        language: classification.language,
      },
      signal,
    ),
    answerPrompt.version,
  );
  const valid = validateAnswer(output, passages);
  if (!valid.ok) return handoff("handoff_no_passages");
  return {
    outcome: "answered",
    action: {
      kind: "reply",
      body: valid.answer,
      sources: toSources(valid.used),
    },
    passageIds: valid.used.map((p) => p.id),
  };
}
