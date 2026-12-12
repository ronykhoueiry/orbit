-- Runs the morning-summary function every 15 minutes; the function itself decides, per person and
-- time zone, whether it is time for their morning summary, reminders or expiry warnings.
-- Before applying: store the project URL and a cron secret in Vault (see docs/SETUP.md, step 4).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'onhand-morning-summary',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'onhand_project_url') || '/functions/v1/morning-summary',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'onhand_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
