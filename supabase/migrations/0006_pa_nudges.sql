-- PA nudges: which yes/no notifications were sent (so each goes once, and only a few a day),
-- and the optional evening wrap-up. Written only by the server job; no one reads it from the app.
create table public.nudge_log (
  user_id uuid not null references auth.users on delete cascade,
  nudge_id text not null,
  sent_on date not null default current_date,
  primary key (user_id, nudge_id)
);
alter table public.nudge_log enable row level security; -- no policies: server (service role) only

alter table public.settings add column if not exists evening_wrap boolean not null default false;
alter table public.push_subscriptions add column if not exists last_evening_on date;
