-- Faturas de afiliado: o que a plataforma pagou de verdade, já líquido.
-- A API não informa faturas; o valor vem da tela "Histórico de Pagamento".
create table public.afiliado_faturas (
  conta_id text not null references public.afiliado_contas (id),
  pago_em date not null,
  valor_liquido numeric not null check (valor_liquido > 0),
  primary key (conta_id, pago_em)
);

alter table public.afiliado_faturas enable row level security;
create policy "admin gerencia faturas" on public.afiliado_faturas
  for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
revoke all on public.afiliado_faturas from anon, authenticated;
grant select, insert, update, delete on public.afiliado_faturas to authenticated, service_role;

-- Registra a fatura e marca como pagos os pedidos que entraram nela: os
-- concluídos até o fim do mês anterior que ainda não tinham sido pagos.
create function public.registrar_fatura(conta text, dia date, valor numeric) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  marcados integer;
begin
  insert into public.afiliado_faturas (conta_id, pago_em, valor_liquido) values (conta, dia, valor);
  update public.afiliado_pedidos set pago_em = dia
  where conta_id = conta and status = 'concluido' and pago_em is null
    and finalizado_em < (date_trunc('month', dia::timestamp) at time zone 'America/Sao_Paulo');
  get diagnostics marcados = row_count;
  return marcados;
end;
$$;
revoke execute on function public.registrar_fatura(text, date, numeric) from public, anon;
grant execute on function public.registrar_fatura(text, date, numeric) to authenticated, service_role;

-- Uma linha por fatura da Shopee; pago_em vazio é a próxima, ainda em aberto.
-- Desconto: 11% da parte paga pela Shopee (regra deduzida das faturas reais).
create view public.shopee_faturas_resumo with (security_invoker = true) as
with pedidos as (
  select p.conta_id, p.pago_em, p.comissao,
    (select coalesce(sum((i ->> 'comissao_shopee')::numeric), 0)
     from jsonb_array_elements(p.itens) i) as parte_shopee
  from public.afiliado_pedidos p
  join public.afiliado_contas c on c.id = p.conta_id and c.plataforma = 'shopee'
  where p.status = 'concluido'
)
select p.conta_id, p.pago_em, count(*) as pedidos,
  round(sum(p.comissao), 2) as bruto,
  round(sum(p.parte_shopee) * 0.11, 2) as desconto_estimado,
  round(sum(p.comissao) - sum(p.parte_shopee) * 0.11, 2) as liquido_estimado,
  f.valor_liquido as liquido_pago
from pedidos p
left join public.afiliado_faturas f on f.conta_id = p.conta_id and f.pago_em = p.pago_em
group by p.conta_id, p.pago_em, f.valor_liquido;
revoke all on public.shopee_faturas_resumo from anon, authenticated;
grant select on public.shopee_faturas_resumo to authenticated, service_role;
