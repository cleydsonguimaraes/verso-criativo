-- Catálogo da loja. Substitui a planilha; o preço fica vazio até ser definido.
create table public.produtos (
  id bigint generated always as identity primary key,
  nome text not null check (nome <> ''),
  categoria text not null check (categoria <> ''),
  subtema text,
  preco numeric(12, 2) check (preco > 0),
  -- A que o preço se refere: "por unidade", "10 unidades", "kit com 3 tags".
  unidade text,
  prazo text,
  descricao text,
  opcoes text[] not null default '{}',
  -- Selo curto que aparece sobre a foto no site.
  destaque text,
  exemplo_pedido text,
  -- Caminho da foto no armazenamento `produtos`.
  foto text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table public.produtos enable row level security;
create policy "admin gerencia produtos" on public.produtos for all to authenticated
  using ((select public.e_admin())) with check ((select public.e_admin()));
create policy "equipe ve produtos" on public.produtos for select to authenticated
  using ((select public.meu_nivel()) is not null);
revoke all on public.produtos from anon, authenticated;
grant select, insert, update, delete on public.produtos to authenticated;

-- As fotos são públicas porque vão aparecer no site. Só a equipe que edita envia.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', true, 5242880, array['image/jpeg']);
create policy "admin gerencia fotos de produtos" on storage.objects for all to authenticated
  using (bucket_id = 'produtos' and (select public.e_admin()))
  with check (bucket_id = 'produtos' and (select public.e_admin()));
