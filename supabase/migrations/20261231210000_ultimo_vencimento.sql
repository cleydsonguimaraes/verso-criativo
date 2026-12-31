-- A assinatura que renova passa a dizer até quando vão as suas parcelas.
alter table public.assinaturas add column ultimo_vencimento date;
-- As que já existem ficam como estavam na tela: até dezembro de 2027.
update public.assinaturas set ultimo_vencimento = (primeiro_vencimento
  + make_interval(months => (2028 * 12 - extract(year from primeiro_vencimento) * 12 - extract(month from primeiro_vencimento))::integer))::date
where parcelas is null;
alter table public.assinaturas
  add check ((parcelas is null) = (ultimo_vencimento is not null)),
  add check (ultimo_vencimento >= primeiro_vencimento);
