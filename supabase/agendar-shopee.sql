-- Rodar UMA vez no SQL Editor do Supabase, depois de publicar a função.
-- Troque os dois valores abaixo só na tela do Supabase. Não salve aqui:
-- este repositório é público.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://SEU-PROJETO.supabase.co', 'projeto_url');
select vault.create_secret('MESMO-VALOR-DO-SYNC_TOKEN', 'sync_token');

-- De hora em hora, no minuto 7.
select cron.schedule('shopee-sync', '7 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'projeto_url')
           || '/functions/v1/shopee-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-token', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
