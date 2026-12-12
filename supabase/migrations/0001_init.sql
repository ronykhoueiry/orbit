-- Onhand schema. Every row belongs to one signed-in person (user_id defaults to auth.uid()),
-- and row level security makes each table private to its owner.

create extension if not exists pgcrypto;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  notes text,
  kind text not null default 'task' check (kind in ('task', 'reminder')),
  due_date date,
  due_time time,
  repeat text not null default 'none' check (repeat in ('none', 'daily', 'weekly', 'monthly', 'yearly')),
  pinned boolean not null default false,
  shared_with text[] not null default '{}',
  done_at timestamptz,
  source text,
  notified_on date, -- last day a push was sent for this item (server use)
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  join_url text,
  notes text,
  kind text not null default 'meeting' check (kind in ('meeting', 'flight', 'event')),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  amount numeric(14, 2) not null,
  currency text not null default 'AED',
  amount_aed numeric(14, 2) not null,
  country text not null default 'UAE' check (country in ('UAE', 'KSA', 'LB')),
  merchant text,
  category text,
  spent_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual', 'sms', 'capture')),
  raw text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '',
  body text not null default '',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  list_id uuid not null references public.lists on delete cascade,
  text text not null,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  tab text not null default 'Personal' check (tab in ('UAE', 'KSA', 'LB', 'Personal')),
  category text,
  file_name text,
  file_path text,
  onedrive_url text,
  doc_number text,
  expires_on date,
  aliases text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  name text not null default '',
  first_used_on date not null default current_date,
  auto_file boolean,
  home_country text not null default 'UAE' check (home_country in ('UAE', 'KSA', 'LB')),
  travel_override text check (travel_override in ('UAE', 'KSA', 'LB')),
  morning_time time not null default '07:00',
  -- secret MacroDroid sends with bank texts; readable only by its owner
  ingest_token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  updated_at timestamptz
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  tz text not null default 'Asia/Dubai',
  last_morning_on date,
  created_at timestamptz not null default now()
);

-- Indexes for the per-user reads and the daily job
create index on public.tasks (user_id, due_date) where done_at is null;
create index on public.meetings (user_id, starts_at);
create index on public.expenses (user_id, spent_at);
create index on public.notes (user_id);
create index on public.lists (user_id);
create index on public.list_items (user_id, list_id);
create index on public.list_items (list_id);
create index on public.documents (user_id, expires_on);
create index on public.push_subscriptions (user_id);

-- Row level security: owner only
do $$
declare t text;
begin
  foreach t in array array['tasks', 'meetings', 'expenses', 'notes', 'lists', 'list_items', 'documents', 'settings', 'push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner reads" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "owner inserts" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "owner updates" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- A list item must point at one of the owner's own lists
alter policy "owner inserts" on public.list_items with check (
  (select auth.uid()) = user_id and exists (select 1 from public.lists l where l.id = list_id and l.user_id = (select auth.uid()))
);

-- Private file bucket for the documents vault: <user_id>/<file>
insert into storage.buckets (id, name, public, file_size_limit)
values ('vault', 'vault', false, 26214400)
on conflict (id) do nothing;

create policy "vault owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "vault owner writes" on storage.objects for insert to authenticated
  with check (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "vault owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'vault' and (storage.foldername(name))[1] = (select auth.uid())::text);
