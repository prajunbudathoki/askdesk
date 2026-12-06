// Neon Function: Document processing (upload trigger) and auto-close (cron).
// See docs/TECH-STACK.md §9–10. Declared in neon.ts once the Neon project exists.
export default {
  async fetch(_request: Request): Promise<Response> {
    return new Response("ingest: not implemented", { status: 501 });
  },
};
