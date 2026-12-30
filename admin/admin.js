import * as api from "./api.js";

const $ = (id) => document.getElementById(id);
const reais = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const somar = (linhas, campo) => linhas.reduce((total, l) => total + Number(l[campo]), 0);
const SAO_PAULO = { timeZone: "America/Sao_Paulo" };
const diaDe = (instante) => new Date(instante).toLocaleDateString("pt-BR", SAO_PAULO);
const diaHora = (instante) => new Date(instante).toLocaleString("pt-BR", { ...SAO_PAULO, dateStyle: "short", timeStyle: "short" });
// Datas sem hora ("2027-01-10"): o meio-dia evita cair no dia anterior.
const data = (dia) => diaDe(`${dia}T12:00:00-03:00`);
const mes = (dia) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { ...SAO_PAULO, month: "long", year: "numeric" });

const PLATAFORMAS = { shopee: "Shopee", mercado_livre: "Mercado Livre" };
const STATUS = { concluido: "Concluída", pendente: "Pendente", cancelado: "Cancelada", desconhecido: "A conferir" };
const POR_VEZ = 50;

/** Cria um elemento. O texto nunca vira HTML, porque vem das lojas. */
function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}
const selo = (texto, tipo) => el("span", { className: `selo ${tipo}` }, texto);
function linha(...celulas) {
  return el("tr", {}, ...celulas.map((c) => (c instanceof HTMLTableCellElement ? c : el("td", {}, c))));
}
const numero = (texto) => el("td", { className: "n" }, String(texto));
const vazia = (colunas, texto) => el("tr", {}, el("td", { colSpan: colunas, className: "fraco" }, texto));

/** Liga um formulário: trava o botão durante o envio e mostra o erro nele. */
function aoEnviar(form, acao) {
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const botao = form.querySelector("button");
    const aviso = form.querySelector(".aviso");
    botao.disabled = true;
    aviso.textContent = "";
    try {
      await acao(Object.fromEntries(new FormData(form)));
      form.reset();
    } catch (e) {
      if (e instanceof api.LoginVencido) mostrarEntrada("form-entrar", e.message);
      else aviso.textContent = e.message;
    } finally {
      botao.disabled = false;
    }
  });
}

function mostrarEntrada(formulario, aviso = "") {
  $("painel").hidden = true;
  $("entrada").hidden = false;
  for (const id of ["form-entrar", "form-senha"]) $(id).hidden = id !== formulario;
  $(formulario).querySelector(".aviso").textContent = aviso;
  $(formulario).querySelector("input").focus();
}

// Comissões

let vendas = [];
let visiveis = POR_VEZ;

function mostrarAtualizacoes(buscas, plataformaDe) {
  const horas = (instante) => (Date.now() - new Date(instante)) / 3_600_000;
  $("atualizacoes").replaceChildren(...buscas.map(({ conta_id, ultima_certa, erro }) => {
    const shopee = plataformaDe[conta_id] === "shopee";
    const atrasada = !ultima_certa || horas(ultima_certa) > (shopee ? 3 : 24 * 7);
    const partes = [`${PLATAFORMAS[plataformaDe[conta_id]]}: ${ultima_certa ? `atualizado em ${diaHora(ultima_certa)}` : "ainda não atualizou"}`];
    if (atrasada) {
      partes.push(shopee
        ? "A busca automática está atrasada"
        : "Para atualizar, abra a página de Métricas do Mercado Livre no Chrome com a extensão");
    }
    if (erro) partes.push(`Erro na última busca: ${erro}`);
    return el("p", { className: atrasada ? "atrasada" : "" }, partes.join(". "));
  }));
}

function mostrarResumo(shopee, ml, pedidos) {
  const pagas = shopee.filter((f) => f.situacao === "paga");
  const proxima = shopee.find((f) => f.situacao !== "paga");
  const emRevisao = ml.filter((m) => m.situacao === "em_revisao");
  const recebidoShopee = somar(pagas, "liquido");
  const recebidoMl = somar(ml, "recebido");
  const aReceberShopee = somar(shopee, "liquido") - recebidoShopee;
  const aReceberMl = somar(ml, "a_receber");
  const pendente = somar(pedidos.filter((p) => p.status === "pendente" && p.plataforma === "shopee"), "comissao");

  const cartao = (titulo, valor, ...notas) =>
    el("div", {}, el("span", {}, titulo), el("b", {}, reais(valor)), ...notas.map((n) => el("small", {}, n)));
  $("resumo").replaceChildren(
    cartao("Já recebido", recebidoShopee + recebidoMl,
      `Shopee ${reais(recebidoShopee)}`, `Mercado Livre ${reais(recebidoMl)}`),
    cartao("A receber", aReceberShopee + aReceberMl,
      `Shopee ${reais(aReceberShopee)}`, `Mercado Livre ${reais(aReceberMl)}`),
    cartao("Próxima da Shopee", proxima?.liquido ?? 0,
      proxima ? `Paga por volta de ${data(proxima.pagamento)}` : "Nenhuma fatura aberta",
      ...(pendente ? [`Fora ${reais(pendente)} em pedidos pendentes`] : [])),
    cartao("Próxima do Mercado Livre", emRevisao[0]?.a_receber ?? 0,
      emRevisao[0] ? `Vendas de ${mes(emRevisao[0].mes)}, em revisão até ${data(emRevisao[0].revisao_ate)}` : "Nada em revisão"),
  );
}

function mostrarFaturas(shopee, ml) {
  const situacoes = { paga: ["Paga", "bom"], fechada: ["Fechada", "espera"], aberta: ["Aberta", "espera"] };
  $("faturas-shopee").replaceChildren(...shopee.toReversed().map((f) =>
    linha(data(f.pagamento), selo(...situacoes[f.situacao]), numero(f.pedidos), numero(reais(f.liquido)))));
  $("faturas-ml").replaceChildren(...ml.toReversed().map((m) =>
    linha(el("td", { className: "mes" }, mes(m.mes)), m.situacao === "paga" ? selo("Paga", "bom") : selo(`Em revisão até ${data(m.revisao_ate)}`, "espera"),
      numero(m.vendas), numero(reais(m.total)))));
  if (!shopee.length) $("faturas-shopee").append(vazia(4, "Nenhuma fatura ainda."));
  if (!ml.length) $("faturas-ml").append(vazia(4, "Nenhuma venda ainda."));
}

function mostrarVendas() {
  const busca = $("busca").value.trim().toLowerCase().replace(/^#/, "");
  const plataforma = $("filtro-plataforma").value;
  const status = $("filtro-status").value;
  const achadas = vendas.filter((v) =>
    (!plataforma || v.plataforma === plataforma) && (!status || v.status === status) &&
    (!busca || v.produto.toLowerCase().includes(busca) || v.pedido_id.toLowerCase().includes(busca)));

  const tipos = { concluido: "bom", cancelado: "ruim" };
  $("contagem").textContent = `${achadas.length} ${achadas.length === 1 ? "pedido" : "pedidos"}, ${reais(somar(achadas, "comissao"))} em comissões antes de descontos`;
  $("vendas").replaceChildren(...achadas.slice(0, visiveis).map((v) => linha(
    diaDe(v.comprado_em),
    el("td", { className: "produto" }, v.produto, el("small", {}, `#${v.pedido_id}`)),
    PLATAFORMAS[v.plataforma],
    selo(STATUS[v.status], tipos[v.status] ?? "espera"),
    numero(reais(v.valor_venda)),
    numero(reais(v.comissao)),
  )));
  if (!achadas.length) $("vendas").append(vazia(6, "Nenhuma venda com esses filtros."));
  $("mais").hidden = achadas.length <= visiveis;
}

async function carregarComissoes() {
  const [contas, shopee, ml, pedidos, buscas] = await Promise.all([
    api.ler("afiliado_contas?select=id,plataforma&order=id"),
    api.ler("shopee_faturas?select=*&order=pagamento,conta_id"),
    api.ler("mercado_livre_faturas?select=*&order=mes"),
    api.ler("afiliado_pedidos?select=conta_id,pedido_id,comprado_em,status,produto,valor_venda,comissao&order=comprado_em.desc,pedido_id"),
    api.ler("ultimas_sincronizacoes?select=*&order=conta_id"),
  ]);
  const plataformaDe = Object.fromEntries(contas.map((c) => [c.id, c.plataforma]));
  vendas = pedidos.map((p) => ({ ...p, plataforma: plataformaDe[p.conta_id] }));
  mostrarAtualizacoes(buscas, plataformaDe);
  mostrarResumo(shopee, ml, vendas);
  mostrarFaturas(shopee, ml);
  mostrarVendas();
}

// Equipe

async function darAcesso(nome, email) {
  const { codigo } = await api.convidar(nome, email);
  $("link").value = `${location.origin}${location.pathname}#convite=${codigo}`;
  $("link-titulo").textContent = `Link de acesso de ${nome}`;
  $("copiar").textContent = "Copiar link";
  $("link-pronto").hidden = false;
  $("link-titulo").focus();
  await carregarEquipe();
}

function confirmarSaida(pessoa) {
  const janela = $("confirmar");
  $("confirmar-texto").textContent = `${pessoa.nome || pessoa.email} deixa de ver o CRM na mesma hora. Você pode dar acesso de novo depois.`;
  janela.returnValue = "";
  janela.showModal();
  return new Promise((resolver) =>
    janela.addEventListener("close", () => resolver(janela.returnValue === "sim"), { once: true }));
}

async function carregarEquipe() {
  const pessoas = await api.funcao("equipe");
  $("pessoas").replaceChildren(...pessoas.map((p) => {
    const nome = p.nome || p.email;
    const novoLink = el("button", { type: "button", ariaLabel: `Gerar link de senha para ${nome}` }, "Link de nova senha");
    novoLink.addEventListener("click", () => tentar(async () => {
      novoLink.disabled = true;
      try {
        await darAcesso(nome, p.email);
      } finally {
        novoLink.disabled = false;
      }
    }));
    const tirar = el("button", { type: "button", className: "perigo", ariaLabel: `Tirar o acesso de ${nome}` }, "Tirar acesso");
    tirar.addEventListener("click", () => tentar(async () => {
      if (!(await confirmarSaida(p))) return;
      await api.funcao("remover_da_equipe", { alvo: p.user_id });
      $("link-pronto").hidden = true;
      await carregarEquipe();
    }));
    return el("li", {},
      el("div", {}, el("b", {}, nome), p.principal ? selo("Principal", "bom") : "",
        el("small", {}, [p.nome && p.email, p.ultimo_acesso ? `último login em ${diaHora(p.ultimo_acesso)}` : "ainda não entrou"].filter(Boolean).join(", "))),
      el("div", { className: "acoes" }, novoLink, p.principal ? "" : tirar));
  }));
}

// Navegação

let principal = false;

async function tentar(acao) {
  $("erro").textContent = "";
  try {
    await acao();
  } catch (e) {
    if (e instanceof api.LoginVencido) mostrarEntrada("form-entrar", e.message);
    else $("erro").textContent = e.message;
  }
}

async function abrirTela() {
  const tela = location.hash === "#equipe" && principal ? "equipe" : "comissoes";
  for (const id of ["comissoes", "equipe"]) $(id).hidden = id !== tela;
  for (const a of document.querySelectorAll("nav a")) {
    if (a.hash === `#${tela}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  await tentar(tela === "equipe" ? carregarEquipe : carregarComissoes);
}

async function abrirPainel() {
  if (!(await api.funcao("e_admin"))) {
    await api.sair();
    throw new Error("Este usuário não tem acesso ao CRM.");
  }
  principal = await api.funcao("e_principal");
  $("menu-equipe").hidden = !principal;
  $("entrada").hidden = true;
  $("painel").hidden = false;
  await abrirTela();
}

async function iniciar() {
  const convite = location.hash.match(/^#convite=([\w-]+)$/)?.[1];
  if (convite) {
    codigoConvite = convite;
    history.replaceState(null, "", location.pathname);
    return mostrarEntrada("form-senha");
  }
  if (!api.temSessao()) return mostrarEntrada("form-entrar");
  try {
    await abrirPainel();
  } catch (e) {
    mostrarEntrada("form-entrar", e.message);
  }
}

let codigoConvite;

aoEnviar($("form-entrar"), async ({ email, senha }) => {
  await api.entrar(email, senha);
  await abrirPainel();
});
aoEnviar($("form-senha"), async ({ senha, repetida }) => {
  if (senha !== repetida) throw new Error("As duas senhas estão diferentes.");
  // Se a senha for recusada, o código já foi usado: a segunda tentativa só troca a senha.
  if (codigoConvite) {
    await api.abrirConvite(codigoConvite);
    codigoConvite = undefined;
  }
  await api.criarSenha(senha);
  await abrirPainel();
});
aoEnviar($("form-convite"), ({ nome, email }) => darAcesso(nome.trim(), email.trim()));

$("copiar").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("link").value).catch(() => {
    $("link").select();
    document.execCommand("copy");
  });
  $("copiar").textContent = "Copiado";
});
$("sair").addEventListener("click", async () => {
  await api.sair();
  location.replace(location.pathname);
});
for (const id of ["busca", "filtro-plataforma", "filtro-status"]) {
  $(id).addEventListener("input", () => {
    visiveis = POR_VEZ;
    mostrarVendas();
  });
}
$("mais").addEventListener("click", () => {
  visiveis += POR_VEZ;
  mostrarVendas();
});
addEventListener("hashchange", () => {
  if (location.hash.startsWith("#convite=")) iniciar();
  else if (!$("painel").hidden) abrirTela();
});

iniciar();
