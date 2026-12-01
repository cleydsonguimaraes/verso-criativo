# Plano de evolução do site Verso Criativo

> Documento de análise e planejamento. Nenhuma mudança de código foi feita junto com ele.
> Data da análise: 01/12/2026 · Base: branch `main`, commit `f49900e`.

## 1. O que existe hoje

### Stack (tecnologias)

O site é **100% estático**: não tem servidor, banco de dados nem etapa de build.

| Parte | Como é feito hoje |
|---|---|
| Página | Um único `index.html` |
| Visual | Tailwind CSS carregado por CDN (`cdn.tailwindcss.com`) + `assets/css/style.css` |
| Ícones | Lucide carregado por CDN (`lucide@latest`) |
| Lógica | JavaScript puro em `assets/js/app.js` (~600 linhas) |
| Produtos | Arquivo fixo `data/produtos.json` (25 produtos fictícios) |
| Carrinho | Salvo no navegador do cliente (`localStorage`) |
| Pedido | Montado como mensagem e enviado pelo **WhatsApp** |
| Pagamento | Fora do site: link manual da **InfinitePay** enviado pelo WhatsApp |

### Estrutura de arquivos

```
index.html            página única (topo, carrossel, catálogo, seção empresas, rodapé, modal, carrinho)
assets/css/style.css  cores da marca, fonte Plus Jakarta Sans, animações
assets/js/app.js      carrossel, filtros, busca, modal de personalização, carrinho, envio ao WhatsApp
assets/img/           logo e favicon
data/produtos.json    catálogo
```

### Funcionalidades existentes

- **Carrossel** com 5 banners (troca a cada 5 s), um por categoria.
- **Catálogo por departamento**: Festas (17 produtos), Volta às Aulas (5), PETs (1), Empresas (1), Natal (1) e "Ver Tudo".
- **Subtemas** gerados automaticamente a partir do campo `subtema` de cada produto.
- **Busca** que procura em todas as categorias.
- **Modal "Personalizar"**: acabamento, quantidade, briefing (tema, nome, idade) e aviso de que vai mandar foto/logo.
- **Carrinho "Meu Pedido"** com total estimado, nome do cliente e data do evento.
- **Finalizar** abre o WhatsApp com o resumo do pedido pronto.

### Problemas encontrados (pequenos, mas valem correção)

1. **Número do WhatsApp é fictício**: `CONFIG.whatsappNumero = "5581999999999"` em `app.js`. Hoje os pedidos do site **não chegam a ninguém**. É a correção mais urgente.
2. O `index.html` aponta para `assets/css/styles.css`, mas o arquivo se chama `style.css` (sem o "s"). O CSS não carrega; o site só funciona porque parte dos estilos está repetida no próprio HTML (e a fonte Plus Jakarta Sans não é aplicada).
3. Links de Instagram, TikTok e Facebook apontam para as páginas iniciais das redes, não para os perfis da loja.
4. O Tailwind por CDN é feito para testes e o próprio Tailwind não recomenda usá-lo em produção (é mais lento e mostra aviso no console). `lucide@latest` também pode mudar sozinho e quebrar ícones.
5. Imagens de produtos vêm do Unsplash (fotos genéricas). Precisarão ser trocadas por fotos reais.
6. Categorias do catálogo (Festas, PETs, Volta às Aulas, Empresas, Natal) não incluem ainda **Casamentos** e **Professores**, citados como públicos do negócio.

## 2. Deploy automático do GitHub para a Hostinger

O repositório é **público** e o site é estático, então o deploy é simples. Há duas formas:

### Opção A (recomendada agora): Git da própria Hostinger

1. hPanel → **Sites** → versocriativo.com.br → **Avançado → Git**.
2. Repositório: `https://github.com/cleydsonguimaraes/verso-criativo.git`, branch `main`, diretório vazio (instala em `public_html`).
   - Atenção: a pasta `public_html` precisa estar vazia antes do primeiro deploy. Faça backup do que está lá.
3. Clique em **Criar** e depois **Implantar** uma vez.
4. Ative **Implantação automática**: a Hostinger mostra uma URL de webhook.
5. No GitHub: repositório → **Settings → Webhooks → Add webhook**, cole a URL, tipo `application/json`, evento "Just the push event".

Resultado: todo merge na `main` publica o site sozinho em poucos segundos.

### Opção B: GitHub Actions + FTP

Útil quando o site passar a ter **build** (Vite, por exemplo), porque a Hostinger só copia arquivos, não roda `npm run build`.

1. hPanel → **Arquivos → Contas FTP**: anotar servidor, usuário e senha.
2. GitHub → **Settings → Secrets and variables → Actions**: criar `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`.
3. Adicionamos um arquivo `.github/workflows/deploy.yml` que faz o build e envia a pasta final por FTP a cada push na `main`.

**Regra de ouro com qualquer opção**: `main` = produção. Toda mudança entra por branch + Pull Request, e só vai para o ar depois do merge.

Observação: o repositório está com **GitHub Pages ativado**. Se não for usado, pode ser desligado (Settings → Pages) para não existir uma segunda cópia do site em outro endereço.

## 3. Arquitetura recomendada para virar loja com CRM

### O que precisamos que o site estático não faz

Login, pedidos guardados, pagamento confirmado automaticamente, painel admin. Tudo isso exige **banco de dados** e **código rodando num servidor** (para guardar as chaves do Mercado Pago com segurança e receber a confirmação de pagamento).

### Opções avaliadas

| Opção | Como fica | Prós | Contras |
|---|---|---|---|
| **1. Site na Hostinger + Supabase** (recomendada) | Front continua na Hostinger; banco, login e arquivos no Supabase; pagamento por funções do Supabase | Funciona em qualquer plano da Hostinger; login pronto (e-mail, Google); plano grátis cobre o início; menos código para manter | Mais um serviço externo; plano grátis pausa o projeto após 7 dias sem acesso (resolvível com o plano pago, ~US$ 25/mês, quando houver vendas) |
| 2. PHP (Laravel) + MySQL na Hostinger | Tudo dentro da Hostinger | Um só fornecedor; MySQL já incluso | Muito mais código (login, segurança, admin do zero); deploy com Composer/migrações é chato em hospedagem compartilhada |
| 3. Next.js na Vercel + banco | Sai da Hostinger para o site | Stack moderna, deploy perfeito com GitHub | Hostinger fica só com domínio/e-mail; muda tudo de uma vez |
| 4. Plataforma pronta (Nuvemshop, Shopify) | Não é código próprio | Rápido | Mensalidade + taxas; CRM e personalização limitados; perde o site atual |

**Recomendação: opção 1.** Mantém o visual e a hospedagem atuais, roda em qualquer plano da Hostinger e entrega login, banco e painel com o menor esforço. O front evolui de HTML solto para um projeto com **Vite** (build gera arquivos estáticos que vão para a Hostinger via GitHub Actions).

### Desenho resumido

```
Cliente ──► versocriativo.com.br (Hostinger, arquivos estáticos)
                │
                ├─► Supabase Auth      (login de clientes e admin)
                ├─► Supabase Postgres  (produtos, pedidos, clientes)
                ├─► Supabase Storage   (fotos de produtos, logos/fotos enviadas pelos clientes)
                └─► Edge Functions ──► Mercado Pago (cria pagamento Pix/cartão)
                                   ◄── webhook (pagamento aprovado → pedido "pago")
```

### Tabelas principais (primeira versão)

- `categorias` (festas, casamentos, empresas, professores, escolas, pets, natal…)
- `produtos` (nome, descrição, preço, prazo, fotos, opções de acabamento, ativo/inativo)
- `clientes` (nome, WhatsApp, e-mail, endereço, origem, observações do CRM)
- `pedidos` (cliente, status, total, frete, data do evento, forma de pagamento)
- `itens_pedido` (produto, quantidade, acabamento, briefing, arquivos)
- `pagamentos` (id no Mercado Pago, status, valor, data)

Status do pedido: `aguardando pagamento → pago → arte em criação → arte aprovada → em produção → enviado/retirada → entregue` (+ `cancelado`).

## 4. Roadmap em etapas

Cada etapa vira uma branch e um Pull Request próprio, revisado antes do merge.

| # | Etapa | Entrega | Precisa de você |
|---|---|---|---|
| 0 | **Correções rápidas** | WhatsApp real, CSS corrigido, redes sociais, versões fixas de bibliotecas | Número do WhatsApp e links das redes |
| 1 | **Deploy automático** | Hostinger Git + webhook (opção A) | Acesso ao hPanel para seguir o passo a passo |
| 2 | **Base do projeto** | Projeto Vite + Tailwind compilado, mesmo visual; deploy por GitHub Actions | Senha FTP nos Secrets do GitHub |
| 3 | **Banco de produtos** | Supabase criado, tabelas, catálogo lido do banco, categorias reais (incl. Casamentos, Professores) | Criar conta Supabase; lista real de produtos/preços/fotos |
| 4 | **Painel admin – produtos** | Área `/admin` com login: cadastrar/editar produtos, fotos, preços, ativar/desativar | E-mail(s) de quem será administrador |
| 5 | **Login de clientes** | Cadastro/entrada por e-mail (e Google, opcional) | Decidir se comprar exige conta |
| 6 | **Carrinho no servidor + checkout** | Carrinho ligado ao cliente, endereço, frete/retirada, pedido gravado no banco | Regras de frete e retirada |
| 7 | **Pagamento** | Mercado Pago (Pix + cartão), confirmação automática por webhook | Conta Mercado Pago, credenciais de produção |
| 8 | **Minhas compras** | Cliente vê pedidos, status, aprova a arte e envia arquivos | — |
| 9 | **Admin – pedidos e CRM** | Lista de pedidos com status, ficha do cliente, histórico, anotações, filtros, exportação | Quais informações acompanhar dos clientes |
| 10 | **Extras** | E-mails/WhatsApp automáticos de status, cupons, relatórios de vendas, SEO, páginas por categoria | Prioridades |

Sugestão de marco: **etapas 0 e 1 já colocam o site atual vendendo pelo WhatsApp**. As etapas 2 a 7 são o "MVP de loja"; 8 a 10 completam o CRM.

## 5. Riscos e cuidados

- **Repositório público**: qualquer pessoa vê o código. Nunca colocar senhas, tokens do Mercado Pago ou chave secreta do Supabase no repositório; usar Secrets do GitHub e variáveis das funções. (A chave "anon" do Supabase pode ficar no front, protegida por regras de acesso no banco.) Se preferir, o repositório pode ser tornado privado; nesse caso o Git da Hostinger precisa de uma "deploy key".
- **LGPD**: com login e pedidos, o site vai guardar dados pessoais. Precisaremos de Política de Privacidade, Termos de Uso e consentimento para comunicações.
- **Preço no navegador**: hoje o total é calculado no navegador. No checkout real o preço sempre será recalculado no servidor, para ninguém alterar o valor.
- **Arquivos dos clientes** (fotos, logos) precisam ficar em área privada, visível só para o cliente e o admin.
- **Plano da Hostinger**: o plano exato muda pouco na opção 1, mas importa para outras opções (Node.js só existe em alguns planos).
- **Dependência do Supabase**: se um dia quiser sair, o banco é Postgres padrão e pode ser exportado.

## 6. Decisões que precisam de você

1. **Qual o plano da Hostinger** (Premium, Business, Cloud, VPS)?
2. **Arquitetura**: seguir com Hostinger + Supabase (recomendado) ou outra opção da tabela?
3. **Pagamento**: trocar a InfinitePay pelo Mercado Pago no checkout automático, ou manter InfinitePay (que tem menos recursos de integração automática)? Dá para manter a InfinitePay para vendas manuais pelo WhatsApp.
4. **Comprar exige conta** ou pode comprar como visitante?
5. **WhatsApp continua** como canal principal de atendimento (aprovação de arte), mesmo com checkout no site?
6. **Lista real de categorias** a exibir (incluir Casamentos, Professores e Escolas como departamentos?).
7. **Frete**: Correios/Melhor Envio, entrega local, retirada? Em qual cidade?
8. **Repositório público ou privado**?
