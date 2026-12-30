-- Três níveis de acesso: o super administrador faz tudo e é o único que vê a
-- equipe; o administrador vê e altera o resto; o membro só vê.
alter table public.administradores
  add column nivel text not null default 'membro'
    check (nivel in ('super', 'administrador', 'membro'));
update public.administradores
  set nivel = case when principal then 'super' else 'administrador' end;
alter table public.administradores drop column principal;
create unique index um_super_administrador on public.administradores (nivel) where nivel = 'super';

-- Nulo para quem não tem acesso ao CRM.
create function public.meu_nivel() returns text
language sql stable security definer set search_path = ''
as $$
  select nivel from public.administradores where user_id = (select auth.uid());
$$;

-- As regras que já usam `e_admin` passam a valer só para quem pode alterar.
create or replace function public.e_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.meu_nivel() in ('super', 'administrador'), false);
$$;
create or replace function public.e_principal() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.meu_nivel() = 'super', false);
$$;

-- Ver os dados basta ter acesso, em qualquer nível.
create policy "equipe ve contas" on public.afiliado_contas
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve pedidos" on public.afiliado_pedidos
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve sincronizacoes" on public.sincronizacoes
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve vendas" on public.vendas
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve custos" on public.custos
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve assinaturas" on public.assinaturas
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve pagamentos" on public.pagamentos
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve limites" on public.mei_anos
  for select to authenticated using ((select public.meu_nivel()) is not null);
create policy "equipe ve comprovantes" on storage.objects
  for select to authenticated
  using (bucket_id = 'comprovantes' and (select public.meu_nivel()) is not null);
drop policy "admin le contas" on public.afiliado_contas;
drop policy "admin le sincronizacoes" on public.sincronizacoes;
drop policy "admin le limites" on public.mei_anos;

drop function public.equipe();
create function public.equipe() returns table (
  user_id uuid, nome text, email text, nivel text, ultimo_acesso timestamptz)
language sql stable security definer set search_path = ''
as $$
  select a.user_id, a.nome, u.email::text, a.nivel, u.last_sign_in_at
  from public.administradores a join auth.users u on u.id = a.user_id
  where public.e_principal()
  order by a.nivel = 'super' desc, a.criado_em;
$$;

create function public.mudar_nivel(alvo uuid, novo text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.e_principal() then
    raise exception 'Só o Super Administrador gerencia a equipe' using errcode = '42501';
  end if;
  if novo is null or novo not in ('administrador', 'membro') then
    raise exception 'Nível inválido';
  end if;
  update public.administradores set nivel = novo where user_id = alvo and nivel <> 'super';
end;
$$;

create or replace function public.remover_da_equipe(alvo uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.e_principal() then
    raise exception 'Só o Super Administrador gerencia a equipe' using errcode = '42501';
  end if;
  delete from public.administradores where user_id = alvo and nivel <> 'super';
end;
$$;

revoke execute on function public.meu_nivel(), public.equipe(),
  public.mudar_nivel(uuid, text) from public, anon;
grant execute on function public.meu_nivel(), public.equipe(),
  public.mudar_nivel(uuid, text) to authenticated;
