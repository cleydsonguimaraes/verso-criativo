-- Tela Equipe do /admin: a pessoa principal dá e tira o acesso das outras.
alter table public.administradores
  add column nome text not null default '',
  -- Só quem é principal gerencia a equipe, e ninguém tira o acesso dele.
  add column principal boolean not null default false;

-- Até aqui só existe o administrador que criou o CRM.
update public.administradores set principal = true;

grant select, insert, update, delete on public.administradores to service_role;

create function public.e_principal() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.administradores where user_id = (select auth.uid()) and principal
  );
$$;

create function public.equipe() returns table (
  user_id uuid, nome text, email text, principal boolean, ultimo_acesso timestamptz)
language sql stable security definer set search_path = ''
as $$
  select a.user_id, a.nome, u.email::text, a.principal, u.last_sign_in_at
  from public.administradores a join auth.users u on u.id = a.user_id
  where public.e_principal()
  order by a.principal desc, a.criado_em;
$$;

-- O login continua existindo, mas deixa de enxergar os dados na mesma hora.
create function public.remover_da_equipe(alvo uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.e_principal() then
    raise exception 'Só o administrador principal gerencia a equipe' using errcode = '42501';
  end if;
  delete from public.administradores where user_id = alvo and not principal;
end;
$$;

revoke execute on function public.e_principal(), public.equipe(),
  public.remover_da_equipe(uuid) from public, anon;
grant execute on function public.e_principal(), public.equipe(),
  public.remover_da_equipe(uuid) to authenticated;

-- Última busca de cada conta, para a tela dizer se os dados estão em dia.
create view public.ultimas_sincronizacoes with (security_invoker = true) as
select conta_id, max(executada_em) filter (where ok) as ultima_certa,
  (array_agg(erro order by id desc))[1] as erro
from public.sincronizacoes group by conta_id;
revoke all on public.ultimas_sincronizacoes from anon, authenticated;
grant select on public.ultimas_sincronizacoes to authenticated;
