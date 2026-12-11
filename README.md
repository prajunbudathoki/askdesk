<div align="center">

# Ask Desk

**Customer support chat that answers from your own Documents and hands the rest to your team.**

Businesses embed a chat widget on their site. An AI Assistant answers Visitors using only the help docs the business uploads, and anything it can't ground in those docs goes to a shared Inbox where a Teammate takes over.

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Neon Postgres](https://img.shields.io/badge/Neon-Postgres%20%2B%20pgvector-00e599?logo=postgresql&logoColor=white)
![Gemini API](https://img.shields.io/badge/Gemini-API-8e75b2?logo=googlegemini&logoColor=white)
![Ollama](https://img.shields.io/badge/Ollama-nomic--embed--text-111111?logo=ollama&logoColor=white)

<a href=".github/assets/askdesk-demo.mp4">
  <img src=".github/assets/demo-preview.gif" alt="A Visitor asks the Ask Desk widget two questions on a customer's website and gets answers grounded in the business's Documents" width="100%">
</a>

**[▶ Watch the full demo (1:37, MP4)](.github/assets/askdesk-demo.mp4)**: customizing the widget, uploading a Document, live AI answers on a customer's site, Handoff, and a Teammate replying from the Inbox. Recorded on a local build. Waiting time was shortened in editing; every answer shown was generated live.

</div>

---

## Contents

- [How it works](#how-it-works)
- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Scripts](#scripts)
- [Widget API](#widget-api)
- [Testing and quality](#testing-and-quality)
- [Deployment](#deployment)
- [Roadmap and known limitations](#roadmap-and-known-limitations)
- [Contributing](#contributing)

## How it works

```mermaid
flowchart LR
    V["Visitor on a<br/>customer's site"] -->|message| W["Widget<br/>(iframe)"]
    W --> C{"Classify<br/>(Gemini)"}
    C -->|Small talk| R1["Short reply"]
    C -->|Off-topic| R2["Polite decline,<br/>offers a Teammate"]
    C -->|Human request| H["Handoff"]
    C -->|Support question| S["Hybrid search over<br/>the Workspace's Passages"]
    S -->|nothing relevant| H
    S -->|top Passages| A["Answer only from<br/>those Passages (Gemini)"]
    A -->|not answerable| H
    A --> R3["Grounded answer"]
    H --> I["Inbox: Waiting"]
    I -->|Teammate replies| HU["Human"]
```

Every Conversation moves forward only: **AI answering → Waiting → Human → Closed**. The Assistant speaks only while a Conversation is *AI answering*; once a Teammate replies, it stays quiet for good.

## Features

**AI Assistant that stays grounded**
- Every Visitor message is **classified first** (support question, small talk, human request, off-topic) with structured output, using the last 10 messages as context.
- Support questions run **hybrid retrieval**: pgvector cosine similarity plus Postgres full-text search, merged with Reciprocal Rank Fusion. The search is filtered to the Workspace in both the query and row-level security.
- Answers are generated **only from the retrieved Passages**, and must cite Passage ids from that set. Anything unanswerable, ungrounded or erroring **hands off** to a Teammate instead of guessing.
- Visitor text and Passages are passed to the model as escaped, delimited *untrusted data*, a guard against prompt injection that is covered by tests.
- Every turn writes an `assistant_turns` row: intent, outcome, Passages used, model, prompt version, tokens, latency.

**Shared Inbox for Teammates**
- A three-pane Inbox with Waiting, Open, Mine and Closed tabs. The selected Conversation lives in the URL, and on a phone the list, thread and details panes each open full screen.
- Each Assistant answer shows **the exact Passages it used**: Document name plus excerpt.
- A reply takes over the Conversation atomically: the first replier becomes the *Handling Teammate*, and a row lock makes concurrent replies safe.
- Closed Conversations are read-only in the UI and enforced on the server.

**Knowledge from your own Documents**
- Upload PDF, Word, Markdown or text files (up to 10 MB each, 50 per Workspace) **straight from the browser to object storage** through presigned URLs.
- Text is **extracted locally**: `unpdf` for PDF, `mammoth` for `.docx`. The real file type is checked from its bytes, so whole files are never sent to a model.
- Files are split by headings or into overlapping windows, embedded with `nomic-embed-text` (768 dimensions), and stored in pgvector.
- Uploading a file with the same name **replaces** the old one only once the new version is ready, so search is never empty for that file.

**Embeddable widget**
- One `<script>` line to install. The widget runs in an iframe and only starts on the Workspace's **Allowed domains**; `localhost` is always allowed for testing.
- The Owner sets the Assistant's name, accent color and greeting, with a **live preview**. Text color is picked by contrast against the accent.
- Anonymous Visitors get a long-lived signed token, so the same browser sees its earlier Conversations. Messages are limited to 2,000 characters and 10 per minute per Visitor.

**Multi-tenant by design**
- Every tenant table has its own `workspace_id` and a **row-level security** policy.
- The app connects as a role that *doesn't own* the tables, so RLS always applies. All SQL goes through a single `withWorkspace()` helper that scopes a transaction to one Workspace.
- **Workspaces are Neon Auth Organizations.** Owners manage widget settings and Allowed domains; Teammates answer Conversations.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src=".github/assets/screenshots/overview.png" alt="Overview: widget setup steps, Appearance settings and a live widget preview"><br><sub><b>Overview</b>: setup steps, Appearance and a live widget preview</sub></td>
    <td width="50%"><img src=".github/assets/screenshots/widget.png" alt="The widget on a customer's website, showing grounded answers, a Handoff and a Teammate's reply"><br><sub><b>Widget</b> on a customer's site: grounded answers, Handoff, Teammate reply</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/assets/screenshots/documents.png" alt="Documents page with upload zone and a list of Ready Documents with their Passage counts"><br><sub><b>Documents</b>: direct-to-storage upload, processing status, Passage counts</sub></td>
    <td width="50%"><img src=".github/assets/screenshots/settings.png" alt="Settings page with the install snippet and the Allowed domains list"><br><sub><b>Settings</b>: one-line install snippet and Allowed domains</sub></td>
  </tr>
</table>

<img src=".github/assets/screenshots/inbox.png" alt="Inbox: a Conversation with grounded Assistant answers, the Passage used, a Handoff, and a Teammate taking over">
<sub><b>Inbox</b>: the Assistant's answers with the Passages behind them, the Handoff, and a Teammate taking over</sub>

## Architecture

```mermaid
flowchart TB
    subgraph Browser
        D["Dashboard<br/>(Teammates)"]
        WG["widget.js loader +<br/>/embed iframe (Visitors)"]
    end
    subgraph Next["Next.js 16 app (apps/web)"]
        RSC["Server Components<br/>+ Server Actions"]
        API["/api/widget/*<br/>route handlers"]
        AS["Assistant turn<br/>(after())"]
        DP["Document processing<br/>(after())"]
        WW["withWorkspace()<br/>tx + set_config"]
    end
    subgraph Neon
        PG[("Postgres<br/>RLS + pgvector")]
        AUTH["Neon Auth<br/>(Organizations)"]
        OS[("Object Storage")]
    end
    GM["Gemini API"]
    OL["Ollama<br/>nomic-embed-text"]

    D --> RSC
    WG --> API
    RSC --> AUTH
    RSC --> WW
    API --> WW
    API --> AS
    RSC --> DP
    D -->|presigned PUT| OS
    DP --> OS
    AS --> GM
    AS --> OL
    DP --> OL
    WW --> PG
```

**Key decisions**

- **Server-side SQL with RLS as a second line of defense.** The browser never queries the database. Each request opens a transaction, sets `app.workspace_id` with `set_config(…, true)`, and RLS policies on every tenant table filter by it. A forgotten `WHERE workspace_id = …` can't leak another Workspace's data, and a query outside `withWorkspace()` sees nothing.
- **Two database roles.** `askdesk_app` (used by the web app) doesn't own the tables, so RLS applies. `askdesk_system` owns them, has `BYPASSRLS`, and is used only for migrations and seeding.
- **A $0 AI stack.** Language tasks use the **Gemini API free tier** through the official `@google/genai` SDK. Embeddings use **Ollama** locally, so Document processing runs in the Next.js server. The models, the embedding dimension and the task prefixes are pinned in `packages/core/src/ai.ts`; changing any of them means re-embedding.
- **Versioned prompts.** Prompts live in `packages/core/src/prompts` with version strings (`classify@1`, `answer@1`). `pnpm eval` runs labelled cases against the live models before a prompt or model change ships.
- **Migrations are plain SQL, applied expand-then-contract** with dbmate. Kysely types are generated from the live schema with `kysely-codegen`.

<details>
<summary><b>Data model</b></summary>

| Table | Purpose |
|---|---|
| `workspaces` | One row per Neon Auth Organization: widget name, accent, greeting, last-seen status |
| `visitors` | Anonymous widget users: label number ("Visitor 4821"), last page, browser/OS |
| `conversations` | State (`ai_answering`, `waiting`, `human`, `closed`), Handling Teammate, timestamps |
| `messages` | Sender (`visitor`, `assistant`, `teammate`, `system`), body, source snapshot, rating |
| `documents` | Uploaded files: status (`uploading`, `processing`, `ready`, `failed`), failure reason |
| `passages` | Chunks of Document text with a `vector(768)` embedding (HNSW) and a `tsvector` (GIN) |
| `allowed_domains` | Sites allowed to load the widget |
| `assistant_turns` | One row per Assistant turn, for metrics, limits and debugging |
| `widget_rate_limits` | Counters for widget abuse limits; added by migration, not used by app code yet (see [Roadmap](#roadmap-and-known-limitations)) |

Every table above has a `workspace_id` with a foreign key and the same RLS policy.
</details>

## Tech stack

| Area | Technology |
|---|---|
| App | [Next.js 16](https://nextjs.org) (App Router, Server Components, Server Actions, `after()`), React 19 |
| UI | Tailwind CSS 4, shadcn/ui on Base UI, Lucide icons, Inter |
| Language | TypeScript (strict), Zod 4 |
| Database | [Neon](https://neon.com) Postgres 18, pgvector (HNSW), full-text search, row-level security |
| Query layer | [Kysely](https://kysely.dev) with generated types (`kysely-codegen`), `@neondatabase/serverless` |
| Migrations | [dbmate](https://github.com/amacneil/dbmate) (plain SQL) |
| Auth | Neon Auth (Better Auth): email + password, verification codes, Organizations |
| Storage | Neon Object Storage (S3-compatible) with presigned uploads |
| AI | Gemini API (`@google/genai`), Ollama with `nomic-embed-text` |
| Parsing | `unpdf` (PDF), `mammoth` (Word) |
| Widget tokens | `jose` (HS256 JWTs) |
| Tooling | pnpm workspaces, Biome, Vitest, Playwright |

## Project structure

```
askdesk/
├── apps/
│   ├── web/                    Next.js app: dashboard, widget, widget API
│   │   └── src/
│   │       ├── app/            routes: dashboard, auth, onboarding, embed, api/widget, widget.js
│   │       ├── components/     dashboard, inbox, documents, settings, widget, ui (shadcn)
│   │       └── lib/
│   │           ├── assistant/  classify → retrieve → answer → commit, Gemini client
│   │           ├── db/         withWorkspace(), Kysely queries, DB tests
│   │           ├── documents/  upload rules, processing pipeline
│   │           └── widget/     tokens, loader, Visitor client
│   └── realtime/               PartyKit server (scaffold; see Roadmap)
├── packages/
│   ├── core/                   shared Zod enums, AI config, versioned prompts
│   └── knowledge/              text extraction, chunking, Ollama embeddings
├── functions/ingest/           Neon Function stub, reserved for the auto-close cron
├── db/
│   ├── migrations/             dbmate SQL migrations (RLS, pgvector, indexes)
│   ├── types.ts                generated Kysely types
│   └── seed.mts                Development-only demo data
├── scripts/eval.ts             prompt and model evaluation (pnpm eval)
├── GLOSSARY.md                 domain vocabulary used in code and UI
└── AGENTS.md                   invariants for contributors and coding agents
```

## Getting started

### Prerequisites

- **Node.js 24+** and **pnpm 10**
- A **[Neon](https://neon.com) project** with Postgres, Neon Auth (Organization plugin enabled) and Object Storage
- **[Ollama](https://ollama.com)** running locally: `ollama pull nomic-embed-text`
- A free **[Gemini API key](https://aistudio.google.com/apikey)**

### 1. Install

```bash
git clone https://github.com/prajunbudathoki/askdesk.git
cd askdesk
pnpm install
cp .env.example apps/web/.env.local   # then fill it in (see below)
```

### 2. Set up the database roles (once per Neon branch)

Create two roles in the Neon console or API, **without** admin access, so neither joins `neon_superuser`:

- `askdesk_app`: the app's role.
- `askdesk_system`: the migration owner.

Then, as the branch owner, run:

```sql
alter role askdesk_system bypassrls;
grant create on schema public to askdesk_system;
create extension if not exists vector;
```

Put the **pooled** `askdesk_app` URL in `DATABASE_URL` and the **direct** `askdesk_system` URL in `SYSTEM_DATABASE_URL`.

### 3. Migrate and generate types

```bash
pnpm db:migrate   # runs as askdesk_system
pnpm db:types     # regenerates db/types.ts
```

### 4. Run

```bash
pnpm dev          # http://localhost:3000
```

Sign up, create a Workspace, upload a Document, then paste the snippet from **Settings** into any page served from `localhost`, which is always an Allowed domain. Ask it a question.

`pnpm db:seed` fills Workspaces on a **Development** branch with realistic demo Conversations. It refuses to run against any other branch.

## Environment variables

All variables live in `apps/web/.env.local`. `.env.example` lists them with empty values.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | Pooled Postgres URL for `askdesk_app` (RLS applies) |
| `SYSTEM_DATABASE_URL` | ✅ for migrations, seed, DB tests | Direct URL for `askdesk_system`; never set it on the web host |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` | ✅ | Neon Auth endpoints for the same branch as the database |
| `NEON_AUTH_COOKIE_SECRET` | ✅ | Signs the session cookie |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `STORAGE_BUCKET` | ✅ | Neon Object Storage credentials and bucket |
| `OLLAMA_BASE_URL` | ✅ | Ollama endpoint for embeddings (default `http://localhost:11434`) |
| `GEMINI_API_KEY` | ✅ for AI replies | Without it, every Visitor message is handed off to a Teammate |
| `GEMINI_CLASSIFY_MODEL`, `GEMINI_ANSWER_MODEL` | optional | Override the default models (`gemini-3.5-flash-lite` for both) |
| `VISITOR_TOKEN_SECRET` | ✅ | Signs widget embed grants and Visitor tokens (32+ characters) |
| `PARTYKIT_SECRET`, `NEXT_PUBLIC_PARTYKIT_HOST` | not yet | Reserved for realtime |

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Start the web app in development |
| `pnpm build` | Build all packages |
| `pnpm lint` / `pnpm format` | Biome lint and format |
| `pnpm typecheck` | TypeScript across the workspace |
| `pnpm test` | Unit tests (offline) |
| `pnpm test:db` | Database tests against a Development branch: RLS isolation, state transitions, races, search |
| `pnpm eval` | Run labelled classification and grounding cases against the live Gemini models |
| `pnpm db:migrate` / `pnpm db:new` | Apply / create dbmate migrations |
| `pnpm db:types` | Regenerate Kysely types from the schema |
| `pnpm db:seed` | Seed demo Conversations (Development branch only) |

## Widget API

The widget talks to the app through these endpoints. Visitors never touch the database directly.

| Route | Auth | Purpose |
|---|---|---|
| `GET /widget.js` | none | Loader that injects the chat iframe |
| `GET /embed/[workspaceId]` | Referer checked against Allowed domains | The widget UI, issued with a 10-minute embed grant |
| `POST /api/widget/session` | embed grant | Exchange the grant for a long-lived Visitor token (new or returning Visitor) |
| `GET /api/widget/conversations` | `Bearer` Visitor token | The Visitor's Conversations and messages. Sources and Teammate ids are never included |
| `POST /api/widget/messages` | `Bearer` Visitor token | Send a message (limits checked first). The Assistant's turn runs after the response |

## Testing and quality

- **Unit tests (Vitest):**
  - intent routing and Handoff rules, answer validation, rank fusion;
  - prompt builders and the untrusted-data escaping;
  - token signing, user-agent parsing, Allowed-domain matching;
  - file sniffing, chunking and embedding batching.
- **Database tests:** they run against a real Neon Development branch.
  - **Isolation:** for every tenant table, a session scoped to Workspace A can't read, insert, update or delete Workspace B's rows, and an unscoped connection sees nothing.
  - **Concurrency and state:** two Teammates replying at once, forward-only transitions, the Visitor message flow.
  - **Search and processing:** hybrid search isolation, and Document processing (when Ollama is running).
- **`pnpm eval`:** 20 labelled classification cases (including prompt-injection attempts) and 6 grounding cases against the live models.
- **CI-ready checks:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm --filter web build`.

## Deployment

Ask Desk hasn't been deployed to production yet. A production setup needs:

1. A Neon **production branch** set up like step 2 above. Run `pnpm db:migrate` there **before** deploying new code; migrations are backward-compatible for exactly this reason.
2. The web app on any Node 24+ host (for example Vercel), with the environment variables above. Never set `SYSTEM_DATABASE_URL` on the web host.
3. An **Ollama host** reachable at `OLLAMA_BASE_URL`. Document processing and question embedding run in the web server.
4. A Gemini API key. On the **free tier**, Google may use prompts and responses to improve its products, so production with real customer data needs a paid tier or another provider.

## Roadmap and known limitations

The full v1 scope and its non-goals are deliberately narrow.

- [ ] **Realtime** delivery over PartyKit. The widget and dashboard currently poll.
- [ ] **Abuse limits for the public widget**: per-IP limits on new Visitors and messages, and a cap on concurrent Assistant turns. The counter table exists; the enforcement doesn't yet.
- [ ] **Turn robustness**:
  - [ ] two Visitor messages sent in quick succession can leave the first unanswered;
  - [ ] a turn interrupted by a server restart isn't swept to Waiting yet.
- [ ] **Better retrieval for follow-ups and non-English questions**: generate a standalone English search query before searching. Full-text search currently needs every query word to appear in a Passage.
- [ ] **"source deleted"** label for answers whose Document was later removed.
- [ ] **Auto-close** Conversations after 24 hours of inactivity (Neon Function cron).
- [ ] **OCR for scanned PDFs**. Today they fail with a clear reason.
- [ ] Teammate **Invites**, and email/Slack alerts for Waiting Conversations.

## Contributing

Issues and pull requests are welcome. Before you start:

- Read **[AGENTS.md](AGENTS.md)**. It lists the invariants every change keeps: Workspace isolation, forward-only states, versioned prompts, expand-then-contract migrations.
- Use the terms in **[GLOSSARY.md](GLOSSARY.md)** exactly: Visitor, Teammate, Assistant, Conversation, Handoff, Document, Passage.
- Keep `pnpm lint`, `pnpm typecheck` and `pnpm test` green. Run `pnpm test:db` for anything touching SQL, and `pnpm eval` when you change a prompt or model.
- After a migration, run `pnpm db:types` and commit the regenerated `db/types.ts`.

---

<div align="center">
<sub>Built by <a href="https://github.com/prajunbudathoki">@prajunbudathoki</a>. No license has been chosen yet, so all rights are reserved.</sub>
</div>
