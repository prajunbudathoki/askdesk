import { describe, expect, it, vi } from "vitest";
import {
  classifyMessage,
  FALLBACK_REPLY,
  normalizeClassification,
} from "./classify";
import { type GenerateJson, ThinkingLevel } from "./gemini";

describe("normalizeClassification", () => {
  it("keeps replies only for small talk and off-topic", () => {
    expect(
      normalizeClassification({
        intent: "support_question",
        language: "en",
        reply: "x",
      }),
    ).toEqual({ intent: "support_question", language: "en", reply: null });
    expect(
      normalizeClassification({
        intent: "small_talk",
        language: "es",
        reply: " ¡Hola! ",
      }),
    ).toEqual({ intent: "small_talk", language: "es", reply: "¡Hola!" });
  });

  it("falls back to a canned reply when the model leaves it out", () => {
    expect(
      normalizeClassification({ intent: "off_topic", language: " " }),
    ).toEqual({
      intent: "off_topic",
      language: "en",
      reply: FALLBACK_REPLY.off_topic,
    });
  });
});

describe("classifyMessage", () => {
  it("calls the classify model with structured output, minimal thinking and no sampling knobs", async () => {
    const generate = vi.fn(async () => ({
      data: { intent: "human_request" as const, language: "en" },
      model: "m",
      inputTokens: 10,
      outputTokens: 2,
    }));
    const result = await classifyMessage(
      [{ sender: "visitor", body: "talk to a human" }],
      { generate: generate as unknown as GenerateJson },
    );
    expect(result.data).toEqual({
      intent: "human_request",
      language: "en",
      reply: null,
    });
    const request = (generate.mock.calls[0] as unknown[])[0] as Record<
      string,
      unknown
    >;
    expect(request.task).toBe("classify");
    expect(request.thinkingLevel).toBe(ThinkingLevel.MINIMAL);
    expect(request.contents).toContain("talk to a human");
    expect(request).not.toHaveProperty("temperature");
  });
});
