-- Comissões de afiliado no CRM (Shopee automática; Mercado Livre lançado à mão).
-- Regra de acesso: só quem está em `administradores` enxerga estes dados.

create table public.administradores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

create function public.e_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.administradores where user_id = (select auth.uid())
  );
$$;

create table public.afiliado_contas (
  id text primary key,
  plataforma text not null check (plataforma in ('shopee', 'mercado_livre')),
  -- Se as comissões desta conta entram no medidor do limite do MEI.
  soma_no_limite_mei boolean not null
);

insert into public.afiliado_contas (id, plataforma, soma_no_limite_mei) values
  ('shopee-1', 'shopee', false),
  ('shopee-2', 'shopee', true),
  ('mercado-livre', 'mercado_livre', true);

-- Uma linha por pedido. Os produtos do pedido ficam em `itens`.
create table public.afiliado_pedidos (
  conta_id text not null references public.afiliado_contas (id),
  pedido_id text not null,
  comprado_em timestamptz not null,
  -- Data em que a plataforma concluiu ou cancelou o pedido.
  finalizado_em timestamptz,
  status text not null
    check (status in ('pendente', 'concluido', 'cancelado', 'desconhecido')),
  status_original text,
  produto text not null,
  valor_venda numeric not null,
  comissao numeric not null,
  sub_id text,
  itens jsonb not null default '[]',
  -- Dia em que o dinheiro caiu na conta. Preenchido por um administrador;
  -- a sincronização nunca mexe nesta coluna.
  pago_em date,
  atualizado_em timestamptz not null default now(),
  primary key (conta_id, pedido_id)
);

create index afiliado_pedidos_comprado_em on public.afiliado_pedidos (comprado_em desc);

-- Diário das sincronizações, para o painel avisar quando ela parar ou falhar.
create table public.sincronizacoes (
  id bigint generated always as identity primary key,
  conta_id text not null references public.afiliado_contas (id),
  executada_em timestamptz not null default now(),
  ok boolean not null,
  pedidos integer not null default 0,
  erro text
);

create index sincronizacoes_recentes on public.sincronizacoes (conta_id, executada_em desc);

alter table public.administradores enable row level security;
alter table public.afiliado_contas enable row level security;
alter table public.afiliado_pedidos enable row level security;
alter table public.sincronizacoes enable row level security;

create policy "admin le contas" on public.afiliado_contas
  for select to authenticated using ((select public.e_admin()));
create policy "admin gerencia pedidos" on public.afiliado_pedidos
  for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "admin le sincronizacoes" on public.sincronizacoes
  for select to authenticated using ((select public.e_admin()));
-- `administradores` fica sem política: só se altera pelo painel do Supabase.

revoke all on public.administradores, public.afiliado_contas,
  public.afiliado_pedidos, public.sincronizacoes from anon, authenticated;
grant select on public.afiliado_contas, public.sincronizacoes to authenticated;
grant select, insert, update, delete on public.afiliado_pedidos to authenticated;
grant select, insert, update, delete on public.afiliado_contas,
  public.afiliado_pedidos, public.sincronizacoes to service_role;
revoke execute on function public.e_admin() from public, anon;
grant execute on function public.e_admin() to authenticated;
