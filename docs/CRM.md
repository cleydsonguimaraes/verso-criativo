# CRM (/crm)

Página estática em `crm/`, no mesmo domínio do site. O endereço é o nome da pasta. Não crie link para ele no site. Entra com o login do Supabase e lê os dados direto do banco.

O menu tem três grupos: Loja, Financeiro e Ajustes.

| Aba | O que tem | De onde vem |
|---|---|---|
| Comissões | Recebido, a receber, faturas, transferências para a empresa | API da Shopee e extensão do Mercado Livre; transferências são registradas na tela |
| Vendas | Vendas diretas, da loja Shopee e do site | Lançadas na tela |
| Produtos | Catálogo com preço, foto e situação | Lançados na tela. O site ainda usa `data/produtos.json` |
| Clientes | Nome, WhatsApp, observações e histórico de compras | Lançados na tela, também ao lançar uma venda |
| Custos | Materiais e ferramentas, em listas separadas, comprados ou não | Lançados na tela |
| Assinaturas | Domínio, hospedagem, IAs, com as parcelas, o cartão e o comprovante de cada uma | Lançadas na tela |
| MEI | Limite do ano e DAS de cada mês | Soma das vendas e comissões; o DAS é registrado na tela |
| Equipe | Quem tem acesso | Só o Super Administrador vê |

O código fica em `crm/app/`: um arquivo por aba, `tela.js` com as peças comuns e `api.js` com a conversa com o Supabase.

## Comprovantes e DAS

Ficam no armazenamento `comprovantes` do Supabase, que é fechado: só quem tem acesso ao CRM abre, por um link que vale 1 minuto. Aceita PDF, JPG, PNG e WebP de até 10 MB.

O DAS de cada mês tem dois arquivos: `guia`, o boleto emitido na Receita, que pode entrar antes de pagar, e `comprovante`, que entra com a data do pagamento. O pagamento só pode ser registrado depois que a guia está anexada; o banco também exige isso.

## Assinaturas

Há dois tipos, na mesma tabela `assinaturas`:

- **Recorrência** (`parcelas` vazio): tem uma parcela por mês ou ano, do `primeiro_vencimento` ao `ultimo_vencimento`, cada uma com o seu pagamento e comprovante. As que estão em aberto não são gravadas: `parcelas.js` calcula as datas, e o pagamento diz qual delas pagou em `vencimento`. Para continuar, aumente o último vencimento.
- **Compra** (`parcelas` preenchido, 1 é à vista): `valor` é o total e `primeiro_vencimento` é a data de aquisição. Tem um pagamento só, e aparece como paga quando ele tem comprovante.

O cartão da recorrência vale para as parcelas em aberto e é copiado para o pagamento, que pode ter outro. Só entram os 4 números finais. Teste: `node --test`.

## Vendas, clientes e produtos

A venda aponta para o cliente (`cliente_id`) e para o produto do catálogo (`produto_id`, vazio quando é algo fora do catálogo). O nome do produto fica copiado em `produto`, para a venda antiga não mudar se o catálogo mudar. A coluna `cliente` é de antes do cadastro e não é mais usada.

## Fotos dos produtos

Ficam no armazenamento `produtos`, que é público porque as fotos vão aparecer no site. Antes de enviar, a tela reduz a foto para até 1200 pixels e grava em JPG, o que também apaga o local onde ela foi feita.

## Limite do MEI

Os limites ficam na tabela `mei_anos`, um por ano, e são cadastrados direto no banco. O primeiro ano da tabela é o de abertura, e `primeiro_mes` diz em que mês o DAS começou.

## Acesso

Quem protege os dados é o banco: só quem está em `administradores` lê alguma coisa, mesmo que outra pessoa crie um login. A tela esconde os botões do Membro, mas é o banco que recusa a alteração.

| Nível (`nivel`) | Pode |
|---|---|
| Super Administrador (`super`) | Tudo, e é o único que vê a aba Equipe. Só existe um |
| Administrador (`administrador`) | Ver e alterar as outras abas |
| Membro (`membro`) | Só ver, inclusive os comprovantes |

No banco, `meu_nivel()` diz o nível de quem entrou, `e_admin()` diz se pode alterar e `e_principal()` se é o Super Administrador.

Ao dar acesso, a função `equipe-convidar` cria o login e devolve um link de uso único, que vale 1 hora. A pessoa cria a própria senha por ele. Nenhum e-mail é enviado: o link é copiado e mandado por quem convidou.

Se o Super Administrador esquecer a senha, a troca é feita em Supabase → Authentication → Users.

## Publicar

O merge publica a página. Mudanças em `supabase/` precisam ser aplicadas no projeto Supabase à parte.
