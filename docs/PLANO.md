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

1. **Número do WhatsApp é fictício**: `CONFIG.whatsappNumero = "5581999999999"` em `app.js`. Hoje os pedidos do site **não chegam a ninguém**. É a correção mais urgente. Número real informado: `5581988509655` (81 98850-9655).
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
                └─► Edge Functions ──► InfinitePay Checkout (cria link Pix/cartão)
                                   ◄── webhook + payment_check (pagamento confirmado → pedido "pago")
```

### Tabelas principais (primeira versão)

- `categorias` (festas, casamentos, empresas, professores, escolas, pets, natal…)
- `produtos` (nome, descrição, preço, prazo, fotos, opções de acabamento, ativo/inativo)
- `clientes` (nome, WhatsApp, e-mail, endereço, origem, observações do CRM)
- `pedidos` (cliente, status, total, frete, data do evento, forma de pagamento)
- `itens_pedido` (produto, quantidade, acabamento, briefing, arquivos)
- `pagamentos` (order_nsu, transaction_nsu, slug e recibo da InfinitePay, método, parcelas, valor, data)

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
| 7 | **Pagamento** | Checkout Integrado InfinitePay (Pix + cartão até 12x), confirmação automática por webhook + `payment_check` | InfiniteTag e uma API key da conta PJ |
| 8 | **Minhas compras** | Cliente vê pedidos, status, aprova a arte e envia arquivos | — |
| 9 | **Admin – pedidos e CRM** | Lista de pedidos com status, ficha do cliente, histórico, anotações, filtros, exportação | Quais informações acompanhar dos clientes |
| 10 | **Extras** | E-mails/WhatsApp automáticos de status, cupons, relatórios de vendas, SEO, páginas por categoria | Prioridades |

Sugestão de marco: **etapas 0 e 1 já colocam o site atual vendendo pelo WhatsApp**. As etapas 2 a 7 são o "MVP de loja"; 8 a 10 completam o CRM.

## 5. Riscos e cuidados

- **Repositório público**: qualquer pessoa vê o código. Nunca colocar senhas, tokens do Mercado Pago ou chave secreta do Supabase no repositório; usar Secrets do GitHub e variáveis das funções. (A chave "anon" do Supabase pode ficar no front, protegida por regras de acesso no banco.) Se preferir, o repositório pode ser tornado privado; nesse caso o Git da Hostinger precisa de uma "deploy key".
- **LGPD**: com login e pedidos, o site vai guardar dados pessoais. Precisaremos de Política de Privacidade, Termos de Uso e consentimento para comunicações.
- **Preço no navegador**: hoje o total é calculado no navegador. No checkout real o preço sempre será recalculado no servidor, para ninguém alterar o valor.
- **Arquivos dos clientes** (fotos, logos) precisam ficar em área privada, visível só para o cliente e o admin.
- **Plano da Hostinger**: informado como "Unlimited" (hospedagem compartilhada). A opção 1 funciona nele sem mudanças, porque a Hostinger só serve os arquivos estáticos.
- **Dependência do Supabase**: se um dia quiser sair, o banco é Postgres padrão e pode ser exportado.

## 6. Decisões que precisam de você

Já respondidas: WhatsApp `81 98850-9655`; Hostinger plano Unlimited; pagamento continua na InfinitePay (ver seção 7).

1. ~~Plano da Hostinger~~ (respondido)
2. **Arquitetura**: seguir com Hostinger + Supabase (recomendado) ou outra opção da tabela?
3. ~~Pagamento~~ (respondido: InfinitePay)
4. **Comprar exige conta** ou pode comprar como visitante?
5. **WhatsApp continua** como canal principal de atendimento (aprovação de arte), mesmo com checkout no site?
6. **Lista real de categorias** a exibir (incluir Casamentos, Professores e Escolas como departamentos?).
7. **Frete**: Correios/Melhor Envio, entrega local, retirada? Em qual cidade?
8. **Repositório público ou privado**?

## 7. Pagamento: InfinitePay (recomendado) x Mercado Pago

> Pesquisa feita em 01/12/2026. Taxas mudam com frequência: confira em infinitepay.io/taxas e mercadopago.com.br/costs-section antes de decidir.

### Resposta curta

**Dá para automatizar com a InfinitePay, e a recomendação é ficar com ela.** Você já tem conta PJ, maquininha e histórico; o Pix sai de graça; e o cartão em 1 dia útil custa menos que no Mercado Pago. A sugestão anterior de trocar não se justifica.

### Como funciona a integração com a InfinitePay (Checkout Integrado)

Fonte: [central de ajuda](https://ajuda.infinitepay.io/pt-BR/articles/10766888-como-usar-o-checkout-integrado-da-infinitepay), [página do Checkout](https://www.infinitepay.io/checkout) e [guia de integração](https://www.infinitepay.io/blog/integracao-infinitepay).

1. Cliente fecha o pedido no site → o pedido é gravado no banco como "aguardando pagamento".
2. Uma função no servidor (Supabase Edge Function) chama `POST https://api.checkout.infinitepay.io/links` com a InfiniteTag (`handle`), os itens (preço em centavos), o número do pedido (`order_nsu`), `redirect_url` e o endereço do webhook. A resposta traz a `url` do pagamento.
3. Cliente paga na tela da InfinitePay (Pix com QR Code ou cartão até 12x, Apple/Google Pay) e volta para o site.
4. A InfinitePay avisa o site pelo webhook. Como **o webhook não tem assinatura**, o servidor confirma chamando `POST https://api.checkout.infinitepay.io/payment_check`; só com `paid: true` o pedido vira "pago".

Sem contrato, mensalidade ou aprovação manual. A API key (começa com `inchk_`) é opcional, mas recomendada: libera opções como limitar parcelas sem juros, desconto no Pix, validade do link e escolher Pix/cartão. Ela fica só no servidor, nunca no repositório.

**Limitações da InfinitePay** (vale saber):
- Não há ambiente de testes (sandbox): o teste é um Pix real de R$ 1,00 e estorno pelo app.
- Estorno só pelo app, não pela API.
- Não existe checkout transparente (o cliente sempre paga na tela da InfinitePay) nem cobrança recorrente.
- Webhook sem assinatura, resolvido com a dupla checagem pelo `payment_check`.
- Débito online não aparece como opção.

### Comparação de taxas (venda online, cartão e Pix)

| | InfinitePay (Checkout/Link) | Mercado Pago (Checkout Pro/link) |
|---|---|---|
| Pix | **0%** | 0,99% |
| Crédito à vista, na hora | 5,49% | 4,98% |
| Crédito à vista, 1 dia útil | **4,20%** | — |
| Crédito à vista, 14 dias | — | 4,49% |
| Crédito à vista, 30 dias | — | 3,99% |
| Crédito 12x (D+1 / na hora) | 16,66% / 18,29% | parcelado com juros repassados ao cliente (tabela própria) |
| Acima de R$ 20 mil/mês, sem antecipação | 2,29% a 2,89% à vista | — |
| Mensalidade | Não | Não |

Fontes: tabela da [página do Link de Pagamento InfinitePay](https://www.infinitepay.io/link-de-pagamento) (o Checkout usa as mesmas taxas de cartão); taxas do Mercado Pago segundo [Gimeven, 14/11/2026](https://gimeven.com.br/blog/gateway-de-pagamento), que cita a tabela oficial. A página oficial de taxas do Mercado Pago não pôde ser lida nesta pesquisa.

Leitura honesta: o Mercado Pago só fica mais barato no cartão se você aceitar esperar 30 dias. Em papelaria personalizada boa parte das vendas tende a ser Pix, onde a InfinitePay não cobra nada.

### Onde o Mercado Pago é melhor

- Ambiente de testes completo, webhooks assinados e SDKs oficiais: integração mais tranquila.
- Checkout transparente (pagar sem sair do site), estorno e assinaturas pela API.
- Marca muito conhecida, o que pode dar confiança a clientes novos.

### Decisão

Integrar a **InfinitePay** na etapa 7 do roadmap. O código fica isolado num "módulo de pagamento", então trocar ou somar o Mercado Pago depois é viável sem refazer o site.
