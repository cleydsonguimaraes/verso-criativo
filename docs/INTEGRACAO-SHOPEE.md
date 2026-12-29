# Comissões da Shopee no CRM

De hora em hora, a função `shopee-sync` pergunta à API de afiliados da Shopee
quais pedidos existem nos últimos 85 dias e atualiza o banco do CRM (Supabase).
Ela substitui o AppScript que preenche a planilha.

- **Pedido novo** entra; **pedido que mudou** (concluído, cancelado) é atualizado. Nada é apagado.
- `pago_em` (dia em que o dinheiro caiu) é preenchido ao registrar a fatura, e a sincronização nunca altera.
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

O token que protege a função é sorteado pelo próprio banco. Você não precisa dele.

## Colocar no ar

1. Aplicar `supabase/migrations` no projeto Supabase `verso-criativo`.
2. Publicar a função `shopee-sync` (com `verify_jwt = false`, como em `supabase/config.toml`).
3. Cadastrar as duas chaves acima.
4. Comparar os pedidos com a planilha. Só então desligar o AppScript.

Pedidos com mais de 85 dias não vêm pela API: precisam ser importados da planilha uma vez.

## Como os pedidos viram fatura

A API lista pedidos, não faturas. A fatura de cada mês reúne os pedidos **concluídos** até o
último dia dele (a Shopee valida no dia seguinte à conclusão). O que não chega a R$ 10
fica para o mês seguinte. O valor pago vem menor que a soma das comissões: conferindo faturas reais, o
desconto equivale a 11% da parte `comissao_shopee` de cada item. Essa regra foi deduzida
dos valores, não está na documentação, e pode diferir em centavos.

Quando a Shopee pagar, registre o valor líquido: `select registrar_fatura('shopee-1', 'AAAA-MM-DD', valor);`.
Isso marca os pedidos incluídos. A visão `shopee_faturas_resumo` mostra as faturas pagas e a próxima.

## Trocar a conta para a titular

Cadastre `SHOPEE_APP_ID_2` e `SHOPEE_SECRET_2`, **sem apagar as primeiras**. As duas
contas passam a sincronizar juntas, e os pedidos pendentes da antiga continuam sendo
atualizados. A segunda (`shopee-2`) já está marcada para somar no limite do MEI.
Quando a antiga não tiver mais pendentes, remova as chaves dela.

## Testes

`node --test supabase/functions/shopee-sync/shopee-sync.test.ts` (Node 22.18 ou mais novo)
