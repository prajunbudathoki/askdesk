-- migrate:up

-- Exactly one Assistant turn per Visitor message (two quick messages, or a
-- retried after(), must never write two turns for the same message).
create unique index assistant_turns_visitor_message_key
  on assistant_turns (visitor_message_id);

-- Fixed-window counters for the public widget API (abuse limits that hold
-- across server instances). `bucket` is e.g. 'session:ip:<hash>' or
-- 'session:workspace'; client IPs are stored only as keyed hashes.
create table widget_rate_limits (
  workspace_id text not null references workspaces (id) on delete cascade,
  bucket text not null check (char_length(bucket) <= 200),
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (workspace_id, bucket, window_start)
);

create index widget_rate_limits_window_idx on widget_rate_limits (window_start);

alter table widget_rate_limits enable row level security;
create policy workspace_isolation on widget_rate_limits
  using (workspace_id = current_setting('app.workspace_id', true))
  with check (workspace_id = current_setting('app.workspace_id', true));

grant select, insert, update, delete on widget_rate_limits to askdesk_app;

-- migrate:down

drop table widget_rate_limits;
drop index assistant_turns_visitor_message_key;
