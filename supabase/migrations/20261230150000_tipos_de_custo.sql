-- Custos passam a ter só dois tipos, a pedido do dono do CRM.
update public.custos set tipo = 'Materiais' where tipo <> 'Ferramentas';
alter table public.custos add check (tipo in ('Materiais', 'Ferramentas'));
