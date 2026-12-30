-- O DAS pode ser guardado antes de pagar: a guia entra primeiro, o pagamento depois.
alter table public.pagamentos
  -- Caminho do boleto do DAS no armazenamento `comprovantes`.
  add column guia text,
  alter column pago_em drop not null,
  add check (pago_em is not null or (tipo = 'das' and guia is not null)),
  add check (guia is null or tipo = 'das');
