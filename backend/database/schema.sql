-- ShopMate AI: database setup.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- It is safe to run again: nothing that already exists is changed.
--
-- Three tables:
--   research_history   saved research reports and listing checks
--   tracked_products   the products a shopper is watching
--   price_points       every price reading taken for a tracked product
--
-- "client_id" is the owner: a random anonymous browser ID for guests, or the
-- account ID for shoppers who log in. It is never a name or an email.

-- ---- Research history -----------------------------------------------------

create table if not exists public.research_history (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null,
  mode        text not null default 'recommend',  -- recommend | compare | alternatives | listing
  query       text not null,                      -- what the shopper asked
  report      text not null,                      -- the report, in Markdown
  model       text,                               -- which AI model wrote it
  meta        jsonb not null default '{}'::jsonb, -- sources, risk level, country, budget
  created_at  timestamptz not null default now()
);

-- Makes "show this shopper's newest reports" fast.
create index if not exists research_history_client_created_idx
  on public.research_history (client_id, created_at desc);

-- ---- Price tracker --------------------------------------------------------

create table if not exists public.tracked_products (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null,
  name             text not null,
  url              text,                    -- the product's page, when the shopper gave one
  currency         text not null,           -- e.g. NPR, INR, USD
  market           text not null default 'global',
  target_price     numeric,                 -- "tell me when it drops to this"
  last_checked_at  timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists tracked_products_client_idx
  on public.tracked_products (client_id, created_at desc);

-- Makes "which products have waited longest for a check" fast (daily check).
create index if not exists tracked_products_last_checked_idx
  on public.tracked_products (last_checked_at asc nulls first);

create table if not exists public.price_points (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.tracked_products (id) on delete cascade,
  price       numeric not null,
  currency    text not null,
  store       text,
  source_url  text,
  method      text not null,                -- 'page' (read from the store's page) | 'search' (estimate)
  confidence  text,
  checked_at  timestamptz not null default now()
);

create index if not exists price_points_product_checked_idx
  on public.price_points (product_id, checked_at desc);

-- ---- Row Level Security: lock every table ----------------------------------
-- We add NO policies on purpose. That means the publishable (public) key can
-- neither read nor write these tables. Only our backend, which uses the
-- secret key, can reach them, and the backend always filters by client_id.

alter table public.research_history enable row level security;
alter table public.tracked_products enable row level security;
alter table public.price_points     enable row level security;

-- Upgrading from StudyMate AI? Its "questions" table is no longer used.
-- You can keep it, or remove it with:  drop table if exists public.questions;
