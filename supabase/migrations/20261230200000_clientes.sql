-- Cadastro de clientes, ligado às vendas.
create table public.clientes (
  id bigint generated always as identity primary key,
  nome text not null check (nome <> ''),
  -- Só números, com o 55 na frente. Único, para a mesma pessoa não entrar duas vezes.
  whatsapp text unique check (whatsapp ~ '^55[0-9]{10,11}$'),
  observacoes text,
  criado_em timestamptz not null default now()
);
alter table public.clientes enable row level security;
create policy "admin gerencia clientes" on public.clientes for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "equipe ve clientes" on public.clientes for select to authenticated
  using ((select public.meu_nivel()) is not null);
revoke all on public.clientes from anon, authenticated;
grant select, insert, update, delete on public.clientes to authenticated;

-- `vendas.produto` continua guardando o nome do que foi vendido na época.
alter table public.vendas
  add column cliente_id bigint references public.clientes (id),
  add column produto_id bigint references public.produtos (id) on delete set null;
create index vendas_cliente on public.vendas (cliente_id);
create index vendas_produto on public.vendas (produto_id);

insert into public.clientes (nome) select distinct cliente from public.vendas where cliente <> '';
update public.vendas v set cliente_id = c.id from public.clientes c where c.nome = v.cliente;
comment on column public.vendas.cliente is 'Texto antigo, sem uso. Vale cliente_id.';
