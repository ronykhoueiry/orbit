-- Money and bank texts were removed from the app. The expenses table was empty when dropped.
drop table if exists public.expenses cascade;
alter table public.settings drop column if exists ingest_token;
