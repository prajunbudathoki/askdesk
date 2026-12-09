-- migrate:up

-- Set when the widget starts on an allowed site, so the dashboard can show
-- that the snippet is installed. Expand-only.
alter table workspaces
  add column widget_last_seen_at timestamptz,
  add column widget_last_seen_origin text;

-- migrate:down

alter table workspaces
  drop column widget_last_seen_origin,
  drop column widget_last_seen_at;
