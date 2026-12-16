-- Places to visit: saved from a Google Maps link or a few words. Owner only.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  type text not null default 'other',
  area text,
  address text,
  lat double precision,
  lng double precision,
  maps_url text,
  note text,
  visited boolean not null default false,
  country text check (country in ('UAE', 'KSA', 'LB')),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index on public.places (user_id);
alter table public.places enable row level security;
create policy "owner reads" on public.places for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner inserts" on public.places for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner updates" on public.places for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner deletes" on public.places for delete to authenticated using ((select auth.uid()) = user_id);
