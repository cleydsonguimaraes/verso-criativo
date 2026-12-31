-- Cartões que pagam as assinaturas. Só o que serve para reconhecer o cartão:
-- o número completo nunca entra aqui.
create table public.cartoes (
  id bigint generated always as identity primary key,
  nome text not null check (nome <> ''),
  bandeira text not null check (bandeira <> ''),
  final text not null check (final ~ '^[0-9]{4}$')
);
alter table public.cartoes enable row level security;
create policy "admin gerencia cartoes" on public.cartoes for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "equipe ve cartoes" on public.cartoes for select to authenticated
  using ((select public.meu_nivel()) is not null);
revoke all on public.cartoes from anon, authenticated;
grant select, insert, update, delete on public.cartoes to authenticated;

-- Assinatura com prazo fechado: contratada em `inicio`, vale `duracao_meses` e é
-- paga em `parcelas` mensais de `valor`. Sem `parcelas`, renova até ser encerrada.
alter table public.assinaturas
  add column cartao_id bigint references public.cartoes (id),
  add column inicio date,
  add column duracao_meses integer check (duracao_meses > 0),
  add column parcelas integer check (parcelas > 0),
  add constraint assinaturas_prazo check (
    num_nulls(inicio, duracao_meses, parcelas) in (0, 3) and (parcelas is null or periodo = 'mensal'));
create index assinaturas_cartao on public.assinaturas (cartao_id);
comment on column public.assinaturas.proximo_vencimento is
  'Renova: a próxima cobrança. Prazo fechado: o vencimento da primeira parcela, que não muda.';

-- Na assinatura que renova, passa para o próximo vencimento. Na de prazo fechado,
-- cada pagamento é uma parcela, e não aceita mais pagamentos do que parcelas.
create or replace function public.pagar_assinatura(
  assinatura bigint, valor numeric, pago_em date, comprovante text) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  total integer;
begin
  update public.assinaturas a set proximo_vencimento = case when a.parcelas is null
    then (a.proximo_vencimento + case a.periodo when 'anual' then interval '1 year' else interval '1 month' end)::date
    else a.proximo_vencimento end
  where a.id = assinatura returning a.parcelas into total;
  if not found then raise exception 'Assinatura não encontrada'; end if;
  if (select count(*) from public.pagamentos p where p.assinatura_id = assinatura) >= total then
    raise exception 'Todas as parcelas já estão pagas';
  end if;
  insert into public.pagamentos (tipo, valor, pago_em, comprovante, assinatura_id)
  values ('assinatura', valor, pago_em, comprovante, assinatura);
end;
$$;
