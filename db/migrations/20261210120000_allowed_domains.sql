-- migrate:up

-- Websites the Owner has approved to load the Workspace's widget (PRD §6).
-- `localhost` is always allowed and never stored. A row matches its host and
-- every subdomain of it.
create table allowed_domains (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null references workspaces (id) on delete cascade,
  domain text not null
    check (domain = lower(domain) and domain ~ '^[a-z0-9.-]+$' and char_length(domain) <= 253),
  created_at timestamptz not null default now(),
  unique (workspace_id, domain)
);

alter table allowed_domains enable row level security;
create policy workspace_isolation on allowed_domains
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));

grant select, insert, delete on allowed_domains to askdesk_app;

-- migrate:down

drop table allowed_domains;
