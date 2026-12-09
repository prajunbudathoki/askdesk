-- migrate:up

-- pgvector must be created by the branch owner first (askdesk_system lacks
-- CREATE on the database); this is a no-op once it exists. See TECH-STACK §5.
create extension if not exists vector;

-- A file uploaded as knowledge for the Assistant (PRD §6 Knowledge).
-- Stored at `workspaces/{workspace_id}/documents/{id}` in object storage.
create table documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 255),
  content_type text not null,
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  status text not null default 'uploading'
    check (status in ('uploading', 'processing', 'ready', 'failed')),
  -- One plain-language line when status = 'failed'.
  error text,
  passage_count integer not null default 0,
  uploaded_by text not null,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (workspace_id, id),
  check ((status = 'failed') = (error is not null))
);

create index documents_workspace_idx on documents (workspace_id, name, created_at desc);

-- A chunk of a Document's text, the unit of retrieval. Embedding model and
-- dimension are pinned (ADR 0001): qwen3-embedding-0-6b, 1024.
create table passages (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references workspaces (id) on delete cascade,
  document_id uuid not null,
  position integer not null,
  heading text,
  content text not null,
  embedding vector(1024) not null,
  search tsvector generated always as (
    to_tsvector('english', coalesce(heading, '') || ' ' || content)
  ) stored,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, document_id)
    references documents (workspace_id, id) on delete cascade,
  unique (document_id, position)
);

create index passages_document_idx on passages (workspace_id, document_id);
create index passages_embedding_idx on passages using hnsw (embedding vector_cosine_ops);
create index passages_search_idx on passages using gin (search);

alter table documents enable row level security;
alter table passages enable row level security;
create policy workspace_isolation on documents
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));
create policy workspace_isolation on passages
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));

grant select, insert, update, delete on documents, passages to askdesk_app;

-- migrate:down

drop table passages;
drop table documents;
