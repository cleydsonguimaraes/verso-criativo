-- Vendas, custos, assinaturas, MEI e comprovantes. Mesma regra de acesso das
-- comissões: só quem está em `administradores` lê e grava.

create table public.vendas (
  id bigint generated always as identity primary key,
  data date not null,
  canal text not null,
  cliente text not null default '',
  produto text not null,
  quantidade integer not null default 1 check (quantidade > 0),
  valor numeric(12, 2) not null check (valor >= 0),
  forma_pagamento text not null default '',
  pago boolean not null default true
);

create table public.custos (
  id bigint generated always as identity primary key,
  item text not null,
  tipo text not null,
  preco numeric(12, 2) not null check (preco >= 0),
  quantidade integer check (quantidade > 0),
  link text check (link ~ '^https://'),
  comprado boolean not null default false,
  comprado_em date,
  cartao text not null default '',
  dia_vencimento integer check (dia_vencimento between 1 and 31),
  parcelas integer check (parcelas > 0)
);

create table public.assinaturas (
  id bigint generated always as identity primary key,
  nome text not null,
  valor numeric(12, 2) not null check (valor >= 0),
  periodo text not null check (periodo in ('mensal', 'anual')),
  proximo_vencimento date not null,
  ativa boolean not null default true
);

-- Tudo que já foi pago ou transferido e tem comprovante.
create table public.pagamentos (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('das', 'assinatura', 'comissao')),
  valor numeric(12, 2) not null check (valor > 0),
  pago_em date not null,
  -- Caminho do arquivo no armazenamento `comprovantes`.
  comprovante text,
  -- DAS: primeiro dia do mês a que o imposto se refere.
  competencia date check (extract(day from competencia) = 1),
  assinatura_id bigint references public.assinaturas (id),
  -- Transferência de comissão: conta de afiliado de onde saiu o dinheiro.
  conta_id text references public.afiliado_contas (id),
  check (
    (competencia is not null) = (tipo = 'das')
    and (assinatura_id is not null) = (tipo = 'assinatura')
    and (conta_id is not null) = (tipo = 'comissao')
  )
);
create unique index pagamentos_das on public.pagamentos (competencia) where tipo = 'das';
create index pagamentos_assinatura on public.pagamentos (assinatura_id);
create index pagamentos_conta on public.pagamentos (conta_id);

-- Limite de faturamento de cada ano. `primeiro_mes` só muda no ano de abertura.
create table public.mei_anos (
  ano integer primary key,
  limite numeric(12, 2) not null,
  primeiro_mes integer not null default 1 check (primeiro_mes between 1 and 12)
);

-- Grava o pagamento e passa a assinatura para o próximo vencimento.
create function public.pagar_assinatura(
  assinatura bigint, valor numeric, pago_em date, comprovante text) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  update public.assinaturas a set proximo_vencimento = (a.proximo_vencimento
    + case a.periodo when 'anual' then interval '1 year' else interval '1 month' end)::date
  where a.id = assinatura;
  if not found then raise exception 'Assinatura não encontrada'; end if;
  insert into public.pagamentos (tipo, valor, pago_em, comprovante, assinatura_id)
  values ('assinatura', valor, pago_em, comprovante, assinatura);
end;
$$;

-- Receita do ano por origem. Venda e comissão entram pela data do pedido, também
-- as que ainda não foram pagas; canceladas ficam fora.
create view public.mei_receitas with (security_invoker = true) as
select extract(year from data)::integer as ano, 'vendas' as origem, true as soma_no_limite,
  sum(valor) as valor
from public.vendas group by 1
union all
select extract(year from p.comprado_em at time zone 'America/Sao_Paulo')::integer, c.id,
  c.soma_no_limite_mei, sum(p.comissao)
from public.afiliado_pedidos p join public.afiliado_contas c on c.id = p.conta_id
where p.status <> 'cancelado' group by 1, 2, 3;

alter table public.vendas enable row level security;
alter table public.custos enable row level security;
alter table public.assinaturas enable row level security;
alter table public.pagamentos enable row level security;
alter table public.mei_anos enable row level security;

create policy "admin gerencia vendas" on public.vendas for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "admin gerencia custos" on public.custos for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "admin gerencia assinaturas" on public.assinaturas for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "admin gerencia pagamentos" on public.pagamentos for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "admin le limites" on public.mei_anos for select to authenticated
  using ((select public.e_admin()));

revoke all on public.vendas, public.custos, public.assinaturas, public.pagamentos,
  public.mei_anos, public.mei_receitas from anon, authenticated;
grant select, insert, update, delete on public.vendas, public.custos,
  public.assinaturas, public.pagamentos to authenticated;
grant select on public.mei_anos, public.mei_receitas to authenticated;
revoke execute on function public.pagar_assinatura(bigint, numeric, date, text) from public, anon;
grant execute on function public.pagar_assinatura(bigint, numeric, date, text) to authenticated;

-- Arquivos fechados: só abrem por um link temporário pedido por um administrador.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
create policy "admin gerencia comprovantes" on storage.objects for all to authenticated
  using (bucket_id = 'comprovantes' and (select public.e_admin()))
  with check (bucket_id = 'comprovantes' and (select public.e_admin()));
