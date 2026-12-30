-- O site lê o catálogo sem login: só o que está ativo e com preço, e só as
-- colunas que aparecem para o cliente.
create policy "site ve produtos a venda" on public.produtos for select to anon
  using (ativo and preco is not null);
grant select (id, nome, categoria, subtema, preco, unidade, prazo, descricao, opcoes, destaque, exemplo_pedido, foto)
  on public.produtos to anon;
