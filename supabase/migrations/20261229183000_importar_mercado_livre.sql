-- Recebe as vendas lidas pela extensão do Chrome na página de Métricas do
-- Mercado Livre. Só administradores podem chamar. Grava tudo ou nada.
create function public.importar_mercado_livre(pedidos jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  total integer;
begin
  if not public.e_admin() then
    raise exception 'Este usuário não é administrador do CRM' using errcode = '42501';
  end if;

  insert into public.afiliado_pedidos as atual (conta_id, pedido_id, comprado_em, status,
    status_original, produto, valor_venda, comissao, itens)
  select 'mercado-livre', p.pedido_id, p.comprado_em, p.status,
    p.status_original, p.produto, p.valor_venda, p.comissao, p.itens
  from jsonb_to_recordset(pedidos) as p (pedido_id text, comprado_em timestamptz, status text,
    status_original text, produto text, valor_venda numeric, comissao numeric, itens jsonb)
  on conflict (conta_id, pedido_id) do update set
    comprado_em = excluded.comprado_em, status = excluded.status,
    status_original = excluded.status_original, produto = excluded.produto,
    valor_venda = excluded.valor_venda, comissao = excluded.comissao,
    itens = excluded.itens, atualizado_em = now();
  get diagnostics total = row_count;

  insert into public.sincronizacoes (conta_id, ok, pedidos) values ('mercado-livre', true, total);
  return total;
end;
$$;
revoke execute on function public.importar_mercado_livre(jsonb) from public, anon;
grant execute on function public.importar_mercado_livre(jsonb) to authenticated;
