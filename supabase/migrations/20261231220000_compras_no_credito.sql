-- Compra (à vista ou parcelada no crédito) passa a ser um registro só: `valor` é o
-- total, `primeiro_vencimento` é a data de aquisição e há no máximo um pagamento.
alter table public.assinaturas
  add column descricao text not null default '',
  add column dia_vencimento integer check (dia_vencimento between 1 and 31);
update public.assinaturas set valor = valor * parcelas where parcelas > 1;
