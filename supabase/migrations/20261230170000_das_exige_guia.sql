-- Pagamento de DAS só entra com o boleto do DAS anexado.
alter table public.pagamentos
  add constraint das_exige_guia check (tipo <> 'das' or guia is not null);
