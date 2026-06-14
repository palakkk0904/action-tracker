-- ============================================================================
-- AI Meeting Action Tracker — initial schema
-- Run this in Supabase: SQL Editor > New query > paste > Run
-- (or via the Supabase CLI: supabase db push)
-- ============================================================================

-- Trigram extension powers fuzzy action matching at the DB layer.
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- ENUM-style constraints are implemented as CHECKs so values stay editable
-- and so the schema does not need migrating to add a value later.
-- ---------------------------------------------------------------------------

-- ============================ MEETINGS =====================================
create table if not exists meetings (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  meeting_type  text not null default 'Internal Team Meeting'
                  check (meeting_type in (
                    'All Hands','Delivery Update','Strategy Meeting',
                    'Client Meeting','Internal Team Meeting')),
  meeting_date  date not null default current_date,
  source_text   text not null,
  summary       jsonb not null default '{}'::jsonb,  -- structured AI summary
  created_at    timestamptz not null default now()
);

create index if not exists meetings_date_idx on meetings (meeting_date desc);
create index if not exists meetings_type_idx on meetings (meeting_type);

-- ============================ ACTIONS ======================================
create table if not exists actions (
  id            uuid primary key default gen_random_uuid(),
  meeting_id    uuid references meetings(id) on delete set null,
  title         text not null,
  description   text default '',
  owner         text default 'Unassigned',
  due_date      date,
  priority      text not null default 'Medium'
                  check (priority in ('High','Medium','Low')),
  status        text not null default 'Open'
                  check (status in ('Open','In Progress','Blocked','Completed','Cancelled')),
  category      text not null default 'General'
                  check (category in (
                    'Delivery','Project','Business','Marketing',
                    'Admin','Operations','General')),
  project_name  text default 'General',
  comments      text default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists actions_status_idx   on actions (status);
create index if not exists actions_owner_idx     on actions (lower(owner));
create index if not exists actions_category_idx  on actions (category);
create index if not exists actions_project_idx   on actions (lower(project_name));
create index if not exists actions_due_idx       on actions (due_date);
-- Trigram index on title to support fuzzy duplicate detection.
create index if not exists actions_title_trgm_idx on actions using gin (title gin_trgm_ops);

-- keep updated_at fresh
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

drop trigger if exists actions_set_updated_at on actions;
create trigger actions_set_updated_at
  before update on actions
  for each row execute function set_updated_at();

-- ============================ DECISIONS ====================================
create table if not exists decisions (
  id          uuid primary key default gen_random_uuid(),
  meeting_id  uuid references meetings(id) on delete cascade,
  decision    text not null,
  owner       text default 'Unassigned',
  created_at  timestamptz not null default now()
);
create index if not exists decisions_meeting_idx on decisions (meeting_id);

-- ============================ RISKS ========================================
create table if not exists risks (
  id          uuid primary key default gen_random_uuid(),
  meeting_id  uuid references meetings(id) on delete cascade,
  risk        text not null,
  severity    text not null default 'Medium'
                check (severity in ('High','Medium','Low')),
  owner       text default 'Unassigned',
  created_at  timestamptz not null default now()
);
create index if not exists risks_meeting_idx on risks (meeting_id);

-- ============================ BLOCKERS =====================================
create table if not exists blockers (
  id            uuid primary key default gen_random_uuid(),
  meeting_id    uuid references meetings(id) on delete cascade,
  blocker       text not null,
  project_name  text default 'General',
  owner         text default 'Unassigned',
  severity      text not null default 'Medium'
                  check (severity in ('High','Medium','Low')),
  status        text not null default 'Open'
                  check (status in ('Open','Resolved')),
  created_at    timestamptz not null default now()
);
create index if not exists blockers_meeting_idx on blockers (meeting_id);
create index if not exists blockers_status_idx  on blockers (status);

-- ---------------------------------------------------------------------------
-- NOTE ON SECURITY MODEL
-- This is a shared internal tool with no per-user auth (single URL for the
-- whole team). All reads/writes go through server-side API routes that use
-- the SERVICE ROLE key, so Row Level Security is intentionally left off and
-- the anon key is never used. If you add auth later, enable RLS here and
-- add a users table + meeting/action ownership columns — no other table
-- changes are required.
-- ---------------------------------------------------------------------------
