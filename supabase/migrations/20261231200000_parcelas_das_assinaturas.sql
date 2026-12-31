-- Cada pagamento de assinatura passa a dizer qual parcela (vencimento) pagou e em
-- qual cartão. Do cartão só entram os 4 números finais, nunca o número completo.
alter table public.assinaturas
  add column parcelas integer check (parcelas > 0),
  add column duracao_meses integer check (duracao_meses > 0),
  add column cartao text not null default '',
  add column bandeira text not null default '',
  add column final text not null default '' check (final ~ '^([0-9]{4})?$');
alter table public.pagamentos
  add column vencimento date,
  add column cartao text not null default '',
  add column bandeira text not null default '',
  add column final text not null default '' check (final ~ '^([0-9]{4})?$');

-- Os pagamentos que já existem são as parcelas logo antes do próximo vencimento.
update public.pagamentos p set vencimento = (a.proximo_vencimento
  - o.ordem * case a.periodo when 'anual' then interval '1 year' else interval '1 month' end)::date
from public.assinaturas a, (select id, row_number() over (partition by assinatura_id order by pago_em desc, id desc) as ordem
  from public.pagamentos where tipo = 'assinatura') o
where a.id = p.assinatura_id and o.id = p.id;
alter table public.pagamentos add check ((vencimento is not null) = (tipo = 'assinatura'));
create unique index pagamentos_parcela on public.pagamentos (assinatura_id, vencimento);

-- A data da assinatura não anda mais: vira a da primeira parcela, e a tela calcula as outras.
alter table public.assinaturas rename column proximo_vencimento to primeiro_vencimento;
update public.assinaturas a set primeiro_vencimento = p.vencimento
from (select assinatura_id, min(vencimento) as vencimento from public.pagamentos group by 1) p
where p.assinatura_id = a.id;
-- Sem uso: gravava o pagamento e andava a data.
revoke execute on function public.pagar_assinatura(bigint, numeric, date, text) from authenticated;
