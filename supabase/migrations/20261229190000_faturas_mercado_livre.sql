-- Receita do Mercado Livre por mês, igual à página "Minha receita", calculada
-- das vendas que a extensão lê. O mês é o da compra, e a comissão fica em
-- revisão até o fim do segundo mês seguinte (novembro: até o fim de janeiro).
-- `situacao` segue o status de cada venda na página, não a data prevista.
create view public.mercado_livre_faturas with (security_invoker = true) as
with por_mes as (
  select p.conta_id,
    date_trunc('month', p.comprado_em at time zone 'America/Sao_Paulo')::date as mes,
    count(*) as vendas,
    coalesce(sum((i ->> 'comissao')::numeric) filter (where i ->> 'status' = 'concluido'), 0) as recebido,
    coalesce(sum((i ->> 'comissao')::numeric) filter (where i ->> 'status' <> 'concluido'), 0) as a_receber
  from public.afiliado_pedidos p
  join public.afiliado_contas c on c.id = p.conta_id and c.plataforma = 'mercado_livre'
  cross join lateral jsonb_array_elements(p.itens) i
  where i ->> 'status' <> 'cancelado'
  group by 1, 2
)
select conta_id, mes, (mes + interval '3 months - 1 day')::date as revisao_ate,
  case when a_receber > 0 then 'em_revisao' else 'paga' end as situacao,
  vendas, recebido, a_receber, recebido + a_receber as total
from por_mes;
revoke all on public.mercado_livre_faturas from anon, authenticated;
grant select on public.mercado_livre_faturas to authenticated, service_role;
