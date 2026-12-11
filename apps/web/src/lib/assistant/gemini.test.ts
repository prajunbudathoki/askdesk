import { ApiError } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { classifyOutput } from "./classify";
import { AssistantError, describeTurnError } from "./errors";
import {
  geminiModel,
  generateJson,
  ThinkingLevel,
  toAssistantError,
  toGeminiSchema,
} from "./gemini";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("toAssistantError", () => {
  it("maps free-tier rate limits, HTTP errors and timeouts", () => {
    expect(
      toAssistantError(new ApiError({ message: "quota", status: 429 })),
    ).toMatchObject({
      code: "rate_limited",
      message: "Gemini rate limit (429)",
    });
    expect(
      toAssistantError(new ApiError({ message: "x", status: 503 })).code,
    ).toBe("model_error");
    const timeout = new DOMException("t", "TimeoutError");
    expect(toAssistantError(timeout).code).toBe("timeout");
    expect(toAssistantError(new Error("socket hang up")).code).toBe(
      "model_error",
    );
  });

  it("never stores the SDK's raw message", () => {
    const leaked = new ApiError({
      message: "key=AIza-secret user said hi",
      status: 400,
    });
    expect(describeTurnError(toAssistantError(leaked))).toBe(
      "Gemini error 400",
    );
    expect(describeTurnError(new Error("visitor text"))).toBe(
      "Unexpected error",
    );
    const embed = Object.assign(new Error("ollama down"), {
      name: "EmbeddingUnavailableError",
    });
    expect(describeTurnError(embed)).toBe("Embeddings unavailable");
  });
});

describe("generateJson", () => {
  it("refuses without GEMINI_API_KEY", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const call = generateJson({
      task: "classify",
      system: "s",
      contents: "c",
      schema: z.object({}),
      maxOutputTokens: 10,
      thinkingLevel: ThinkingLevel.MINIMAL,
      timeoutMs: 1000,
    });
    await expect(call).rejects.toEqual(
      new AssistantError("not_configured", "Gemini isn't configured"),
    );
    await expect(call).rejects.toMatchObject({ code: "not_configured" });
  });
});

describe("config", () => {
  it("uses pinned models unless overridden by env", () => {
    vi.stubEnv("GEMINI_CLASSIFY_MODEL", "");
    expect(geminiModel("classify")).toBe("gemini-3.5-flash-lite");
    vi.stubEnv("GEMINI_ANSWER_MODEL", "gemini-next");
    expect(geminiModel("answer")).toBe("gemini-next");
  });

  it("sends JSON Schema without $schema", () => {
    const schema = toGeminiSchema(classifyOutput) as Record<string, unknown>;
    expect(schema).not.toHaveProperty("$schema");
    expect(schema.required).toEqual(["intent", "language"]);
  });
});
