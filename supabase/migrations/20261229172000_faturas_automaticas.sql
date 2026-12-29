-- As faturas da Shopee passam a sair só dos pedidos que vêm da API, sem digitar nada.
drop view public.shopee_faturas_resumo;
drop function public.registrar_fatura(text, date, numeric);
drop table public.afiliado_faturas;
update public.afiliado_pedidos set pago_em = null where conta_id like 'shopee-%';

-- Regras (conferidas com as faturas de 10/11 e 10/12/2026, iguais até no centavo):
-- * entram os pedidos concluídos no mês; a Shopee paga por volta do dia 10 seguinte;
-- * mês com menos de R$ 10 acumulados não gera fatura e soma na próxima;
-- * desconto de 11% só na parte da comissão paga pela Shopee;
-- * cada parte é arredondada por item antes de somar.
-- `paga` quer dizer que o dia 10 passou: a API não informa o depósito em si.
create view public.shopee_faturas with (security_invoker = true) as
with recursive por_mes as (
  select p.conta_id,
    date_trunc('month', p.finalizado_em at time zone 'America/Sao_Paulo')::date as mes,
    count(distinct p.pedido_id) as pedidos,
    sum(round((i ->> 'comissao_shopee')::numeric, 2)
      + round((i ->> 'comissao_vendedor')::numeric, 2)) as bruto,
    sum(round((i ->> 'comissao_shopee')::numeric * 0.89, 2)
      + round((i ->> 'comissao_vendedor')::numeric, 2)) as liquido
  from public.afiliado_pedidos p
  join public.afiliado_contas c on c.id = p.conta_id and c.plataforma = 'shopee'
  cross join lateral jsonb_array_elements(p.itens) i
  where p.status = 'concluido'
  group by 1, 2
), meses as (
  select *, row_number() over (partition by conta_id order by mes) as n from por_mes
), acumulado as (
  select m.*, m.bruto as saldo, 1 as fatura from meses m where n = 1
  union all
  select m.*,
    case when a.saldo >= 10 then 0 else a.saldo end + m.bruto,
    case when a.saldo >= 10 then a.fatura + 1 else a.fatura end
  from acumulado a join meses m on m.conta_id = a.conta_id and m.n = a.n + 1
), faturas as (
  select conta_id, fatura, max(mes) as ultimo_mes, sum(pedidos) as pedidos,
    sum(bruto) as bruto, sum(liquido) as liquido,
    date_trunc('month', now() at time zone 'America/Sao_Paulo')::date as mes_atual
  from acumulado group by conta_id, fatura
), datadas as (
  select *, (case when bruto < 10 then greatest(ultimo_mes, mes_atual) else ultimo_mes end
    + interval '1 month 9 days')::date as pagamento
  from faturas
)
select conta_id, pagamento,
  case when pagamento <= (now() at time zone 'America/Sao_Paulo')::date then 'paga'
    when bruto < 10 or ultimo_mes >= mes_atual then 'aberta'
    else 'fechada' end as situacao,
  pedidos, bruto, bruto - liquido as desconto, liquido
from datadas;
revoke all on public.shopee_faturas from anon, authenticated;
grant select on public.shopee_faturas to authenticated, service_role;
