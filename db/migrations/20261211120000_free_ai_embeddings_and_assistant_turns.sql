-- migrate:up

-- Embeddings move to nomic-embed-text via Ollama (ADR 0004): 768 dimensions.
-- Changing the type in place is safe only while no Passages exist: nothing
-- could ever be embedded under the old model (the AI Gateway was never
-- enabled), and no deployed code reads this column yet. Refuse otherwise.
do $$
begin
  if exists (select 1 from passages) then
    raise exception 'passages is not empty: re-embedding needs an expand-then-contract migration';
  end if;
end $$;

drop index passages_embedding_idx;
alter table passages alter column embedding type vector(768);
create index passages_embedding_idx on passages using hnsw (embedding vector_cosine_ops);

-- One row per Assistant turn (TECH-STACK §6): the source for PRD metrics,
-- the daily reply limit and debugging.
create table assistant_turns (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references workspaces (id) on delete cascade,
  conversation_id uuid not null,
  -- The Visitor message this turn responds to.
  visitor_message_id uuid not null,
  -- The Assistant's reply, when it sent one.
  reply_message_id uuid,
  intent text check (intent in ('support_question', 'small_talk', 'human_request', 'off_topic')),
  language text,
  outcome text not null check (outcome in (
    'answered', 'small_talk', 'declined', 'handoff_requested',
    'handoff_no_passages', 'handoff_no_documents', 'handoff_limit', 'error'
  )),
  passage_ids uuid[] not null default '{}',
  model text,
  prompt_version text,
  input_tokens integer,
  output_tokens integer,
  latency_ms integer,
  error text,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, conversation_id)
    references conversations (workspace_id, id) on delete cascade
);

create index assistant_turns_daily_idx on assistant_turns (workspace_id, created_at);

alter table assistant_turns enable row level security;
create policy workspace_isolation on assistant_turns
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));

grant select, insert on assistant_turns to askdesk_app;

-- migrate:down

drop table assistant_turns;
do $$
begin
  if exists (select 1 from passages) then
    raise exception 'passages is not empty: 768-dim vectors cannot become vector(1024)';
  end if;
end $$;
drop index passages_embedding_idx;
alter table passages alter column embedding type vector(1024);
create index passages_embedding_idx on passages using hnsw (embedding vector_cosine_ops);
