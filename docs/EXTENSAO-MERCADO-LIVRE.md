# Vendas do Mercado Livre no CRM

O Mercado Livre não tem API de afiliados. A extensão em `extensao-mercado-livre/` lê a
tabela **Vendas** da página de Métricas, com a conta já aberta no Chrome, e envia ao CRM.

- Funciona ao abrir a página de Métricas (no máximo uma vez por hora) ou pelo botão **Atualizar agora**.
- Passa por todas as páginas da lista. Se não ler todas as vendas, não envia nada.
- Venda repetida é atualizada, não duplicada. Recusada fica com comissão zero.
- Não acessa a senha do Mercado Livre. Guarda só o login do CRM.

## Instalar

1. Criar o usuário em Supabase → Authentication → Users e incluí-lo na tabela `administradores`.
2. Baixar a pasta `extensao-mercado-livre` e descompactar em um lugar fixo do computador.
3. Em `chrome://extensions`, ligar o **Modo do desenvolvedor** e clicar em **Carregar sem compactação**.
4. Clicar no ícone da extensão, entrar com o usuário do CRM e usar **Atualizar agora**.

Se o Mercado Livre mudar a página, ajuste `leitor.js`. Teste: `node --test extensao-mercado-livre/leitor.test.js`.
