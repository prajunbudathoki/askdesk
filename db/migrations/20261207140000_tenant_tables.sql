-- migrate:up

-- Run as askdesk_system, which owns these tables (and has BYPASSRLS). The web
-- app connects as askdesk_app: not an owner, so every policy below applies.
-- Neon Auth ids (Organization = Workspace, user = Teammate) are stored as text,
-- with no foreign keys into neon_auth.

create table workspaces (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table visitors (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references workspaces (id) on delete cascade,
  -- Shown as "Visitor 4821". Not unique: it's a label, not an identifier.
  label_number integer not null default (floor(random() * 9000) + 1000)::integer
    check (label_number between 1000 and 9999),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_page_url text,
  browser text,
  os text,
  unique (workspace_id, id)
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references workspaces (id) on delete cascade,
  visitor_id uuid not null,
  state text not null default 'ai_answering'
    check (state in ('ai_answering', 'waiting', 'human', 'closed')),
  handling_teammate_id text,
  -- Name at the time they took over, so it survives the Teammate's removal.
  handling_teammate_name text,
  handed_off_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, visitor_id)
    references visitors (workspace_id, id) on delete cascade,
  check ((state = 'closed') = (closed_at is not null)),
  check (handling_teammate_id is null or state in ('human', 'closed'))
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references workspaces (id) on delete cascade,
  conversation_id uuid not null,
  sender text not null check (sender in ('visitor', 'assistant', 'teammate', 'system')),
  teammate_id text,
  teammate_name text,
  body text not null,
  -- Assistant only: snapshot of the Passages used,
  -- [{ "documentName": text, "excerpt": text, "deleted"?: bool }].
  sources jsonb,
  rating text check (rating in ('up', 'down')),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, conversation_id)
    references conversations (workspace_id, id) on delete cascade,
  check ((sender = 'teammate') = (teammate_id is not null)),
  check (sender = 'assistant' or (sources is null and rating is null))
);

-- Inbox list: per Workspace, by state, ordered by activity.
create index conversations_inbox_idx
  on conversations (workspace_id, state, last_message_at desc);
create index conversations_mine_idx
  on conversations (workspace_id, handling_teammate_id, last_message_at desc)
  where handling_teammate_id is not null;
create index conversations_closed_idx
  on conversations (workspace_id, closed_at desc) where state = 'closed';
create index conversations_visitor_idx
  on conversations (workspace_id, visitor_id, created_at desc);
create index messages_thread_idx
  on messages (workspace_id, conversation_id, created_at);

-- Row-level security: one policy shape on every tenant table.
alter table workspaces enable row level security;
alter table visitors enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;

create policy workspace_isolation on workspaces
  using (id = current_setting('app.workspace_id', true))
  with check (id = current_setting('app.workspace_id', true));
create policy workspace_isolation on visitors
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));
create policy workspace_isolation on conversations
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));
create policy workspace_isolation on messages
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));

-- askdesk_app: only what the app needs. No delete on workspaces (Workspace
-- deletion is a later, Owner-only flow).
grant usage on schema public to askdesk_app;
grant select, insert, update on workspaces to askdesk_app;
grant select, insert, update, delete on visitors, conversations, messages to askdesk_app;

-- migrate:down

drop table messages;
drop table conversations;
drop table visitors;
drop table workspaces;
