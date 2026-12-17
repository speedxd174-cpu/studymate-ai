-- StudyMate AI: database setup for question history.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- (We will do this together in Phase 5.)

create table if not exists public.questions (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null,          -- random anonymous browser ID, not a person
  question    text not null,
  answer      text not null,
  model       text,                   -- which AI model wrote the answer
  created_at  timestamptz not null default now()
);

-- Makes "show this browser's newest questions" fast.
create index if not exists questions_client_created_idx
  on public.questions (client_id, created_at desc);

-- Row Level Security: lock the table.
-- We add NO policies on purpose. That means the publishable (public) key can
-- neither read nor write this table. Only our backend, which uses the secret
-- key, can reach it, and the backend always filters by client_id.
alter table public.questions enable row level security;
