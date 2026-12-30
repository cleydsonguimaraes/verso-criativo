-- Agenda a função shopee-sync de hora em hora.
-- O token que protege a função é sorteado aqui dentro do banco e guardado no
-- cofre (Vault): ninguém precisa copiar, e ele não aparece neste arquivo.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select vault.create_secret(
  gen_random_uuid()::text || gen_random_uuid()::text, 'sync_token',
  'Token que o agendador usa para chamar a função shopee-sync'
);

-- A função pergunta ao banco se o token recebido é o certo.
create function public.sync_token_confere(recebido text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'sync_token' and decrypted_secret = recebido
  );
$$;
revoke execute on function public.sync_token_confere(text) from public, anon, authenticated;
grant execute on function public.sync_token_confere(text) to service_role;

-- No minuto 7 de cada hora.
select cron.schedule('shopee-sync', '7 * * * *', $$
  select net.http_post(
    url := 'https://aspqpcoemlbtrsazlmef.supabase.co/functions/v1/shopee-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-token', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
