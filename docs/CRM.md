# CRM (/bastidores)

Página estática em `bastidores/`, no mesmo domínio do site. O endereço é o nome da pasta, escolhido para não ser um dos que robôs costumam tentar (`/admin`, `/painel`, `/login`). Não crie link para ele no site. Entra com o login do Supabase e lê os dados direto do banco.

- **Comissões:** recebido, a receber, próximas faturas, vendas e última atualização da Shopee e do Mercado Livre.
- **Equipe:** só o administrador principal vê. Dá acesso, gera link de nova senha e tira acesso.

## Acesso

Quem protege os dados é o banco: só quem está em `administradores` lê alguma coisa, mesmo que outra pessoa crie um login.

Ao dar acesso, a função `equipe-convidar` cria o login e devolve um link de uso único, que vale 1 hora. A pessoa cria a própria senha por ele. Nenhum e-mail é enviado: o link é copiado e mandado por quem convidou.

Se o administrador principal esquecer a senha, a troca é feita em Supabase → Authentication → Users.

## Publicar

O merge publica a página. Mudanças em `supabase/` precisam ser aplicadas no projeto Supabase à parte.
