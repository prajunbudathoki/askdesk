import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { DB } from "@db/types";
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import { getDocument, insertDocument } from "../db/queries/documents";
import { withWorkspace } from "../db/with-workspace";
import { deleteObject, headObject, presignUpload } from "../storage/s3";
import { processDocument } from "./process";
import { documentObjectKey } from "./upload";

// End to end against the Development branch and its object storage, with a
// fake Ollama (ADR 0004) so no model is needed; one test also uses the real
// local Ollama when it serves nomic-embed-text.

const REAL_OLLAMA = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const realOllamaUp = await fetch(`${REAL_OLLAMA}/api/tags`, {
  signal: AbortSignal.timeout(2_000),
})
  .then((r) => r.json() as Promise<{ models?: { name: string }[] }>)
  .then((t) => !!t.models?.some((m) => m.name.startsWith("nomic-embed-text")))
  .catch(() => false);

let system: Kysely<DB>;
let ollama: Server;
let ollamaUrl: string;
const embedInputs: string[][] = [];
const workspaces: string[] = [];
const keys: string[] = [];

beforeAll(async () => {
  system = rawDb(process.env.SYSTEM_DATABASE_URL);
  ollama = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => {
      body += c;
    });
    req.on("end", () => {
      const { input } = JSON.parse(body) as { input: string[] };
      embedInputs.push(input);
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          embeddings: input.map((_, i) => Array(768).fill((i + 1) / 1000)),
        }),
      );
    });
  });
  await new Promise<void>((r) => ollama.listen(0, "127.0.0.1", r));
  ollamaUrl = `http://127.0.0.1:${(ollama.address() as AddressInfo).port}`;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await Promise.all(keys.map((k) => deleteObject(k).catch(() => {})));
  await Promise.all(workspaces.map((id) => dropFixture(system, id)));
  await system.destroy();
  await new Promise((r) => ollama.close(r));
});

async function upload(workspaceId: string, name: string, text: string) {
  const id = await withWorkspace(workspaceId, (db) =>
    insertDocument(db, {
      workspaceId,
      name,
      contentType: "text/markdown",
      sizeBytes: text.length,
      uploadedBy: "user-test",
    }),
  );
  const key = documentObjectKey(workspaceId, id);
  keys.push(key);
  const res = await fetch(await presignUpload(key, "text/markdown"), {
    method: "PUT",
    headers: { "Content-Type": "text/markdown" },
    body: text,
  });
  expect(res.ok).toBe(true);
  return id;
}

const md = (v: string) =>
  `# Pricing\n\nPlans start at $10 (${v}).\n\n## Refunds\n\nWithin 30 days.\n`;

it("processes a Markdown Document to ready and replaces the older same-name one", async () => {
  vi.stubEnv("OLLAMA_BASE_URL", ollamaUrl);
  const f = await createFixture(system);
  workspaces.push(f.workspaceId);
  const ws = f.workspaceId;

  const first = await upload(ws, "Pricing.md", md("v1"));
  expect(await processDocument(ws, first)).toEqual({
    outcome: "ready",
    passageCount: 2,
    replaced: 0,
  });
  // A second trigger for the same Document does nothing.
  expect(await processDocument(ws, first)).toMatchObject({
    outcome: "skipped",
  });
  expect(embedInputs.at(-1)).toEqual([
    "search_document: Pricing\n\nPlans start at $10 (v1).",
    "search_document: Refunds\n\nWithin 30 days.",
  ]);

  const second = await upload(ws, "Pricing.md", md("v2"));
  expect(await processDocument(ws, second)).toEqual({
    outcome: "ready",
    passageCount: 2,
    replaced: 1,
  });
  const docs = await withWorkspace(ws, async (db) => ({
    first: await getDocument(db, first),
    second: await getDocument(db, second),
  }));
  expect(docs.first).toBeUndefined();
  expect(docs.second).toMatchObject({ status: "ready", passageCount: 2 });
  const passages = await system
    .selectFrom("passages")
    .select("content")
    .where("workspace_id", "=", ws)
    .orderBy("position")
    .execute();
  expect(passages.map((p) => p.content)).toEqual([
    "Plans start at $10 (v2).",
    "Within 30 days.",
  ]);
  // The replaced Document's file is gone too.
  expect(await headObject(documentObjectKey(ws, first))).toBeNull();
}, 180_000);

it("fails quickly with a plain reason when Ollama is down", async () => {
  // Nothing listens on port 9 (discard) locally.
  vi.stubEnv("OLLAMA_BASE_URL", "http://127.0.0.1:9");
  const f = await createFixture(system);
  workspaces.push(f.workspaceId);
  const id = await upload(f.workspaceId, "FAQ.md", md("x"));
  const started = Date.now();
  expect(await processDocument(f.workspaceId, id)).toEqual({
    outcome: "failed",
    reason: "Couldn't process right now. Try again later.",
  });
  expect(Date.now() - started).toBeLessThan(10_000);
  expect(
    await withWorkspace(f.workspaceId, (db) => getDocument(db, id)),
  ).toMatchObject({
    status: "failed",
    error: "Couldn't process right now. Try again later.",
    passageCount: 0,
  });
}, 120_000);

it("fails a Document whose file never arrived", async () => {
  vi.stubEnv("OLLAMA_BASE_URL", ollamaUrl);
  const f = await createFixture(system);
  workspaces.push(f.workspaceId);
  const id = await withWorkspace(f.workspaceId, (db) =>
    insertDocument(db, {
      workspaceId: f.workspaceId,
      name: "Ghost.md",
      contentType: "text/markdown",
      sizeBytes: 10,
      uploadedBy: "user-test",
    }),
  );
  expect(await processDocument(f.workspaceId, id)).toEqual({
    outcome: "failed",
    reason: "The upload didn't finish. Upload the file again.",
  });
});

it.skipIf(!realOllamaUp)(
  "embeds with the real Ollama: unit-length 768-dimension vectors",
  async () => {
    vi.stubEnv("OLLAMA_BASE_URL", REAL_OLLAMA);
    const f = await createFixture(system);
    workspaces.push(f.workspaceId);
    const ws = f.workspaceId;
    const body = Array.from(
      { length: 40 },
      (_, i) =>
        `Paragraph ${i}: refunds are available within 30 days of purchase for annual plans, and monthly plans can be cancelled at any time from Settings.`,
    ).join("\n\n");
    const first = await upload(ws, "Refunds.md", `# Refunds\n\n${body}\n`);
    const ready = await processDocument(ws, first);
    expect(ready).toMatchObject({ outcome: "ready", replaced: 0 });
    const second = await upload(ws, "Refunds.md", "# Refunds\n\nNo refunds.\n");
    expect(await processDocument(ws, second)).toEqual({
      outcome: "ready",
      passageCount: 1,
      replaced: 1,
    });

    const firstCount = ready.outcome === "ready" ? ready.passageCount : 0;
    expect(firstCount).toBeGreaterThan(3);
    const rows = await sql<{ document_id: string; dims: number; norm: number }>`
      select document_id, vector_dims(embedding) as dims,
             vector_norm(embedding) as norm
      from passages where workspace_id = ${ws}
    `.execute(system);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]?.document_id).toBe(second);
    expect(rows.rows[0]?.dims).toBe(768);
    expect(rows.rows[0]?.norm).toBeCloseTo(1, 3);
  },
  180_000,
);
