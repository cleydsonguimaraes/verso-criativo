# Comissões da Shopee no CRM

De hora em hora, a função `shopee-sync` pergunta à API de afiliados da Shopee
quais pedidos existem nos últimos 85 dias e atualiza o banco do CRM (Supabase).
Ela substitui o AppScript que preenche a planilha.

- **Pedido novo** entra; **pedido que mudou** (concluído, cancelado) é atualizado. Nada é apagado.
- `pago_em` (dia em que o dinheiro caiu) é lançado à mão, e a função nunca altera.
- Cada execução deixa uma linha em `sincronizacoes`, com o erro se houver. O painel
  pode usar isso para avisar quando a sincronização parar.
- Só pessoas na tabela `administradores` leem os dados.

## Chaves

**Este repositório é público. Chave nenhuma entra aqui, nem em conversa.**
Cadastre direto no Supabase, em Edge Functions → Secrets:

| Nome | O que é |
|---|---|
| `SHOPEE_APP_ID` | AppID da conta de afiliado atual |
| `SHOPEE_SECRET` | Senha da API dessa conta |
| `SYNC_TOKEN` | Texto longo e aleatório, inventado por você |

## Colocar no ar

1. Criar o projeto no Supabase e aplicar `supabase/migrations`.
2. Cadastrar as três chaves acima.
3. Publicar a função `shopee-sync` (com `verify_jwt = false`, como em `supabase/config.toml`).
4. Rodar `supabase/agendar-shopee.sql` no SQL Editor.
5. Comparar os pedidos com a planilha. Só então desligar o AppScript.

Pedidos com mais de 85 dias não vêm pela API: precisam ser importados da planilha uma vez.

## Trocar a conta para a titular

Cadastre `SHOPEE_APP_ID_2` e `SHOPEE_SECRET_2`, **sem apagar as primeiras**. As duas
contas passam a sincronizar juntas, e os pedidos pendentes da antiga continuam sendo
atualizados. A segunda (`shopee-2`) já está marcada para somar no limite do MEI.
Quando a antiga não tiver mais pendentes, remova as chaves dela.

## Testes

`node --test supabase/functions/shopee-sync/shopee-sync.test.ts` (Node 22.18 ou mais novo)
