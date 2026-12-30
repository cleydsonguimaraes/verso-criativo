# Vendas do Mercado Livre no CRM

O Mercado Livre não tem API de afiliados. A extensão em `extensao-mercado-livre/` lê a
tabela **Vendas** da página de Métricas, com a conta já aberta no Chrome, e envia ao CRM.

- Funciona ao abrir a página de Métricas (no máximo uma vez por hora) ou pelo botão **Atualizar agora**.
- Passa por todas as páginas da lista. Se não ler todas as vendas, não envia nada.
- Venda repetida é atualizada, não duplicada. Recusada fica com comissão zero.
- Não acessa a senha do Mercado Livre. Guarda só o login do CRM.

## Recebido e a receber

A visão `mercado_livre_faturas` soma as vendas por mês da compra, como a página **Minha receita**:
o que já foi pago, o que está em revisão e até quando. Não precisa ler essa página.

## Instalar

1. Criar o usuário em Supabase → Authentication → Users e incluí-lo na tabela `administradores`, com o nível `administrador` ou `super`. O Membro não envia vendas.
2. Baixar a pasta `extensao-mercado-livre` e descompactar em um lugar fixo do computador.
3. Em `chrome://extensions`, ligar o **Modo do desenvolvedor** e clicar em **Carregar sem compactação**.
4. Clicar no ícone da extensão, entrar com o usuário do CRM e usar **Atualizar agora**.

Se o Mercado Livre mudar a página, ajuste `leitor.js`. Teste: `node --test extensao-mercado-livre/leitor.test.js`.
