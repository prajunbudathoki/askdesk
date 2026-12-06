# Ask Desk

Intercom-style support chat: businesses embed a widget, Visitors get answers from the business's own Documents via an AI Assistant, or a Teammate takes over. v1 is a private beta, built solo in a fixed 8-week budget.

## Read before working

- **Scope or behaviour question** (what a feature does, whether to build it): [docs/PRD.md](docs/PRD.md). Its non-goals (§7) are binding: cut, don't add.
- **Where code goes or how services connect**: [docs/TECH-STACK.md](docs/TECH-STACK.md).
- **Styling any UI** (colors, type, buttons, motion): [docs/DESIGN.md](docs/DESIGN.md).
- **Naming anything** (tables, types, routes, UI copy): [GLOSSARY.md](GLOSSARY.md). Use its terms exactly.
- **Revisiting a settled choice** (embeddings, Data API, Organizations): [docs/adr/](docs/adr/) first.
- **Writing Next.js code**: [apps/web/AGENTS.md](apps/web/AGENTS.md). This Next.js version differs from your training data.

## Vocabulary

Humans who answer chats are **Teammates** (role `owner` or `member`); the AI is the **Assistant**. "Agent" is not a domain word in this codebase. Conversation states, intents and roles live as Zod enums in `packages/core`; import them rather than redeclaring strings.

## Invariants

Each of these protects a PRD requirement. Keep them true in every change. Some named pieces (`withWorkspace`, `packages/core/prompts`, `pnpm eval`) are still unbuilt: create them in this shape the first time a change needs them.

- **Workspace isolation.** All SQL runs server-side, inside `withWorkspace(workspaceId, fn)`, after verifying the caller belongs to that Workspace. Every tenant table has its own `workspace_id` column and an RLS policy on `app.workspace_id`. The `askdesk_system` role is reserved for the auto-close cron and migrations. ([ADR 0002](docs/adr/0002-server-side-sql-with-rls-not-data-api.md))
- **Kysely is the query layer.** Raw `sql` is for pgvector and full-text only. After any migration, run `pnpm db:types`.
- **Migrations are expand-then-contract.** Production migrates before new code deploys, so each migration must work with the currently deployed code.
- **Conversation states move forward only:** `ai_answering → waiting → human → closed`. Any Teammate reply moves to `human`. The Assistant speaks only in `ai_answering`.
- **Classify first.** Every Visitor message is classified before retrieval. Off-topic stops at the classifier; the Assistant answers only from retrieved Passages and hands off when none fit.
- **Prompts are versioned.** Editing a prompt in `packages/core/prompts` means bumping its version string and running `pnpm eval`. Each Assistant turn writes an `assistant_turns` row.
- **Postgres is the source of truth; PartyKit relays.** The realtime server verifies tokens and broadcasts; it holds no database access.

## UI

shadcn/ui here is built on **Base UI**, not Radix: compose with the `render` prop, not `asChild`. A link styled as a button is `<Button render={<Link href="…" />} nativeButton={false}>`. Add components from `apps/web` with `pnpm dlx shadcn@latest add <name>`. `cn` comes from shadcn's `cn` package, which is intended.

## Done means

- `pnpm lint`, `pnpm typecheck` and `pnpm test` are green (Biome is the linter and formatter).
- UI changes are checked in the running app (`pnpm dev`), not only by type-check.
- A new domain term is added to `GLOSSARY.md`; a hard-to-reverse, surprising trade-off gets an ADR; a change to scope or stack is reflected in the PRD or TECH-STACK doc.
