-- Rename server-side names from Onhand to On It. Project ref, keys and tables stay the same.
select vault.update_secret(id, new_name => 'onit_cron_secret') from vault.secrets where name = 'onhand_cron_secret';

create or replace function public.cron_secret_ok(s text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'onit_cron_secret' and decrypted_secret = s);
$$;

select cron.unschedule('onhand-morning-summary');
select cron.schedule('onit-morning-summary', '*/15 * * * *', $cmd$
  select net.http_post(
    url := 'https://xkiyfosvygxquqhgpjaq.supabase.co/functions/v1/morning-summary',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'onit_cron_secret')
    ),
    body := '{}'::jsonb
  );
$cmd$);
