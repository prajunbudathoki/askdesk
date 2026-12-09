-- migrate:up

-- Widget settings the Owner controls (PRD §6 Widget). Expand-only: defaults
-- keep existing rows and the currently deployed code valid.
alter table workspaces
  add column assistant_name text not null default 'Assistant'
    check (char_length(assistant_name) between 1 and 40),
  add column accent_color text not null default '#ffffff'
    check (accent_color ~ '^#[0-9a-f]{6}$'),
  add column greeting text not null default 'Hi there! How can we help you today?'
    check (char_length(greeting) between 1 and 200);

-- migrate:down

alter table workspaces
  drop column greeting,
  drop column accent_color,
  drop column assistant_name;
