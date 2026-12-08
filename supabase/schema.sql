-- TaskFlow schema for Supabase.
-- Run this once: Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run (everything uses "if not exists" / "or replace").

-- ───────────────────────── Tables ─────────────────────────

create table if not exists public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  category     text not null default 'General',
  priority     text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  -- Kept as text on purpose: the app stores local "YYYY-MM-DDTHH:mm" strings,
  -- and a timestamptz column would silently shift them by your timezone offset.
  deadline     text not null default '',
  recurrence   text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  amount       numeric(12, 2),                       -- null = no amount (Payment tasks only)
  installments integer not null default 1 check (installments >= 1),
  items        jsonb not null default '[]'::jsonb,   -- checklist: [{ "text": "...", "done": false }]
  status       text not null default 'active' check (status in ('active', 'completed', 'aborted')),
  earned       numeric(4, 1) not null default 0,     -- points this task earned (1, 0.5 or 0)
  versions     jsonb not null default '[]'::jsonb,   -- undo history: [{ "at": "...", "data": {...} }]
  created_at   timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists tasks_status_idx on public.tasks (status);

create table if not exists public.audit (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  action text not null,
  task   text not null
);

-- Single-row table holding the running points total.
create table if not exists public.stats (
  id     integer primary key default 1 check (id = 1),
  points numeric(10, 1) not null default 0
);

insert into public.stats (id) values (1) on conflict (id) do nothing;

-- ───────────────────── Atomic points update ─────────────────────
-- Adds (or subtracts, with a negative number) points in a single statement,
-- so two requests at once can never overwrite each other's total.

create or replace function public.add_points(delta numeric)
returns numeric
language sql
set search_path = ''
as $$
  update public.stats set points = points + delta where id = 1 returning points;
$$;

-- ───────────────────────── Security ─────────────────────────
-- Only the TaskFlow server (using the secret key) may touch this data.
-- RLS is on with no policies, and anon/authenticated are cut off completely,
-- so the public publishable key can never read or write your tasks.

alter table public.tasks enable row level security;
alter table public.audit enable row level security;
alter table public.stats enable row level security;

revoke all on public.tasks, public.audit, public.stats from anon, authenticated;
revoke all on function public.add_points(numeric) from public, anon, authenticated;

-- Explicit grants for the server role (harmless if Supabase already granted them).
grant all on public.tasks, public.audit, public.stats to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.add_points(numeric) to service_role;
