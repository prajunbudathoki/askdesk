import { EMBEDDING } from "@askdesk/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMBED_BATCH_SIZE,
  EmbeddingInputTooLongError,
  EmbeddingUnavailableError,
  embedDocuments,
  embedQuery,
  toVectorLiteral,
} from "./embed";
import { failureFor } from "./failure";

const vec = (x = 0.01) => Array(EMBEDDING.dimensions).fill(x) as number[];

type Call = {
  url: string;
  body: { model: string; input: string[] } & Record<string, unknown>;
};

let calls: Call[];
let reply: (call: Call) => Response | Promise<Response>;

beforeEach(() => {
  calls = [];
  reply = (call) =>
    Response.json({ embeddings: call.body.input.map(() => vec()) });
  vi.stubEnv("OLLAMA_BASE_URL", "http://ollama.test:11434/");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const call = { url, body: JSON.parse(String(init.body)) };
      calls.push(call);
      return reply(call);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("embedDocuments", () => {
  it("batches, prefixes and keeps order", async () => {
    const texts = Array.from(
      { length: EMBED_BATCH_SIZE + 5 },
      (_, i) => `t${i}`,
    );
    reply = (call) =>
      Response.json({
        embeddings: call.body.input.map((s) =>
          vec(Number(/t(\d+)$/.exec(s)?.[1]) / 1000),
        ),
      });
    const out = await embedDocuments(texts);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe("http://ollama.test:11434/api/embed");
    expect(calls[0]?.body).toMatchObject({
      model: "nomic-embed-text",
      truncate: false,
      keep_alive: "10m",
    });
    expect(calls[0]?.body.input).toHaveLength(EMBED_BATCH_SIZE);
    expect(calls[0]?.body.input[0]).toBe("search_document: t0");
    expect(calls[1]?.body.input).toHaveLength(5);
    expect(out).toHaveLength(texts.length);
    expect(out[33]?.[0]).toBeCloseTo(0.033);
  });

  it("sends nothing for no texts", async () => {
    expect(await embedDocuments([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("rejects a vector of the wrong length or with non-finite values", async () => {
    reply = () => Response.json({ embeddings: [vec().slice(1)] });
    await expect(embedDocuments(["a"])).rejects.toThrow(
      EmbeddingUnavailableError,
    );
    reply = () =>
      Response.json({ embeddings: [[...vec().slice(1), Number.NaN]] });
    await expect(embedDocuments(["a"])).rejects.toThrow(
      EmbeddingUnavailableError,
    );
  });

  it("rejects a count mismatch", async () => {
    reply = () => Response.json({ embeddings: [vec()] });
    await expect(embedDocuments(["a", "b"])).rejects.toThrow(
      /1 embeddings for 2 inputs/,
    );
  });

  it("explains a missing model", async () => {
    reply = () =>
      Response.json(
        { error: 'model "nomic-embed-text" not found, try pulling it first' },
        { status: 404 },
      );
    const err = await embedDocuments(["a"]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmbeddingUnavailableError);
    expect(String(err)).toContain("ollama pull nomic-embed-text");
  });

  it("maps an over-long input to its own error", async () => {
    reply = () =>
      Response.json(
        { error: "the input length exceeds the context length" },
        { status: 400 },
      );
    const err = await embedDocuments(["a"]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmbeddingInputTooLongError);
    expect(err).toBeInstanceOf(EmbeddingUnavailableError);
    expect(failureFor(err).message).toBe(
      "Part of this file is too dense to process.",
    );
  });

  it("maps a network error to EmbeddingUnavailableError", async () => {
    reply = () => {
      throw new TypeError("fetch failed");
    };
    const err = await embedDocuments(["a"]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EmbeddingUnavailableError);
    expect(String(err)).toContain("unreachable");
    expect(failureFor(err).message).toBe(
      "Couldn't process right now. Try again later.",
    );
  });

  it("maps a 500 to EmbeddingUnavailableError", async () => {
    reply = () => new Response("boom", { status: 500 });
    await expect(embedDocuments(["a"])).rejects.toThrow(/HTTP 500/);
  });

  it("propagates the caller's abort", async () => {
    const controller = new AbortController();
    const reason = new Error("caller gave up");
    controller.abort(reason);
    reply = () => {
      throw new DOMException("aborted", "AbortError");
    };
    await expect(
      embedDocuments(["a"], { signal: controller.signal }),
    ).rejects.toBe(reason);
  });
});

describe("embedQuery", () => {
  it("prefixes the query and returns one vector", async () => {
    const v = await embedQuery("How much?");
    expect(calls[0]?.body.input).toEqual(["search_query: How much?"]);
    expect(v).toHaveLength(EMBEDDING.dimensions);
  });

  it("defaults to localhost", async () => {
    vi.stubEnv("OLLAMA_BASE_URL", "");
    await embedQuery("x");
    expect(calls[0]?.url).toBe("http://localhost:11434/api/embed");
  });
});

describe("toVectorLiteral", () => {
  it("formats a pgvector literal", () => {
    const v = vec(0.5);
    v[0] = -0.25;
    const lit = toVectorLiteral(v);
    expect(lit.startsWith("[-0.25,0.5,")).toBe(true);
    expect(lit.endsWith(",0.5]")).toBe(true);
  });

  it("validates length and values", () => {
    expect(() => toVectorLiteral([1, 2, 3])).toThrow(/768-dimension/);
    const bad = vec();
    bad[3] = Number.POSITIVE_INFINITY;
    expect(() => toVectorLiteral(bad)).toThrow(/non-finite/);
  });
});
