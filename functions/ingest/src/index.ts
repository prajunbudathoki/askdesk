// Neon Function `ingest`: retired as the Document pipeline (ADR 0004).
// Documents are now processed by the web app (apps/web/src/lib/documents/
// process.ts, using @askdesk/knowledge) because embeddings come from an
// Ollama a Neon Function can't reach. This Function stays reserved for the
// auto-close cron (TECH-STACK §10); until then every request is a 404.

export default {
  async fetch(_request: Request): Promise<Response> {
    return Response.json({ error: "not found" }, { status: 404 });
  },
};
