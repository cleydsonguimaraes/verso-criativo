// Peças usadas por todas as abas: textos, tabelas, formulário e avisos.
import * as api from "./api.js";

export const $ = (id) => document.getElementById(id);
export const reais = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const somar = (linhas, campo) => linhas.reduce((total, l) => total + Number(l[campo]), 0);
export const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const SAO_PAULO = { timeZone: "America/Sao_Paulo" };
export const diaDe = (instante) => new Date(instante).toLocaleDateString("pt-BR", SAO_PAULO);
export const diaHora = (instante) => new Date(instante).toLocaleString("pt-BR", { ...SAO_PAULO, dateStyle: "short", timeStyle: "short" });
// Datas sem hora ("2027-01-10"): o meio-dia evita cair no dia anterior.
export const data = (dia) => diaDe(`${dia}T12:00:00-03:00`);
export const mes = (dia) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("pt-BR", { ...SAO_PAULO, month: "long", year: "numeric" });
/** Hoje em São Paulo, como "2026-12-30". */
export const hoje = () => new Date().toLocaleDateString("sv-SE", SAO_PAULO);

/** Para buscar sem depender de acento nem de maiúscula. */
export const semAcento = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const NIVEIS = { super: "Super Administrador", administrador: "Administrador", membro: "Membro" };
export const PLATAFORMAS = { shopee: "Shopee", mercado_livre: "Mercado Livre" };

/** Cria um elemento. O texto nunca vira HTML, porque vem de fora. */
export function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}
export const selo = (texto, tipo) => el("span", { className: `selo ${tipo}` }, texto);
export const linha = (...celulas) =>
  el("tr", {}, ...celulas.map((c) => (c instanceof HTMLTableCellElement ? c : el("td", {}, c))));
export const numero = (texto) => el("td", { className: "n" }, String(texto));
export const cartao = (titulo, valor, ...notas) =>
  el("div", {}, el("span", {}, titulo), el("b", {}, valor), ...notas.map((n) => el("small", {}, n)));

/** Troca as linhas da tabela. No celular, cada célula mostra o título da coluna. */
export function preencher(id, linhas, textoVazio) {
  const titulos = [...$(id).closest("table").querySelectorAll("th")].map((th) => th.textContent);
  for (const tr of linhas) [...tr.cells].forEach((td, i) => (td.dataset.titulo = titulos[i]));
  $(id).replaceChildren(...(linhas.length ? linhas
    : [el("tr", {}, el("td", { colSpan: titulos.length, className: "fraco vazia" }, textoVazio))]));
}

/** Faz algo com o servidor. Se der errado, mostra o erro no alto da tela. */
export async function tentar(acao) {
  $("erro").textContent = "";
  try {
    await acao();
  } catch (e) {
    if (e instanceof api.LoginVencido) loginVencido(e);
    else {
      $("erro").textContent = e.message;
      $("erro").scrollIntoView({ block: "center" });
    }
  }
}
function loginVencido(e) {
  for (const janela of document.querySelectorAll("dialog[open]")) janela.close();
  document.dispatchEvent(new CustomEvent("login-vencido", { detail: e.message }));
}

export function botao(texto, acao, props = {}) {
  const b = el("button", { type: "button", ...props }, texto);
  b.addEventListener("click", () => tentar(async () => {
    b.disabled = true;
    try {
      await acao();
    } finally {
      b.disabled = false;
    }
  }));
  return b;
}
export const acoes = (...botoes) => el("td", {}, el("div", { className: "acoes" }, ...botoes));

/** Liga um formulário: trava o botão durante o envio e mostra o erro nele. */
export function aoEnviar(form, acao) {
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const enviar = form.querySelector("button.principal");
    const aviso = form.querySelector(".aviso");
    if (enviar.disabled) return;
    enviar.disabled = true;
    aviso.textContent = "";
    try {
      await acao(Object.fromEntries(new FormData(form)));
      form.reset();
    } catch (e) {
      if (e instanceof api.LoginVencido) loginVencido(e);
      else aviso.textContent = e.message;
    } finally {
      enviar.disabled = false;
    }
  });
}

/** Pergunta antes de algo que não dá para desfazer com um clique. */
export function confirmar(titulo, texto, sim) {
  const janela = $("confirmar");
  $("confirmar-titulo").textContent = titulo;
  $("confirmar-texto").textContent = texto;
  $("confirmar-sim").textContent = sim;
  janela.returnValue = "";
  janela.showModal();
  return new Promise((resolver) =>
    janela.addEventListener("close", () => resolver(janela.returnValue === "sim"), { once: true }));
}

/** "1.234,56", "1234,56" e "1234.56" viram 1234.56. */
export function lerValor(texto) {
  let t = texto.replace(/R\$|\s/g, "");
  if (t.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error(`Não entendi o valor "${texto}". Escreva como 1.234,56.`);
  return Number(t);
}

/** "(81) 98888-7777" vira "5581988887777". */
export function lerTelefone(texto) {
  const numeros = texto.replace(/\D/g, "");
  if (/^[1-9]\d{9,10}$/.test(numeros)) return `55${numeros}`;
  if (/^55\d{10,11}$/.test(numeros)) return numeros;
  throw new Error("Escreva o WhatsApp com DDD, como (81) 98888-7777.");
}
export const telefone = (numeros) => numeros.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");

const CAMPOS = {
  texto: (c, valor) => el("input", { value: valor ?? "", maxLength: 200 }),
  link: (c, valor) => el("input", { type: "url", value: valor ?? "", placeholder: "https://", pattern: "https://.*" }),
  valor: (c, valor) => el("input", { value: valor == null ? "" : Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 }), inputMode: "decimal", placeholder: "0,00" }),
  telefone: (c, valor) => el("input", { type: "tel", value: valor ? telefone(valor) : "", placeholder: "(81) 98888-7777" }),
  numero: (c, valor) => el("input", { type: "number", min: 1, max: c.maximo ?? 1_000_000, value: valor ?? "" }),
  digitos: (c, valor) => el("input", { value: valor ?? "", inputMode: "numeric", maxLength: c.quantos, pattern: `[0-9]{${c.quantos}}`, title: `${c.quantos} números`, autocomplete: "off" }),
  data: (c, valor) => el("input", { type: "date", value: valor ?? "" }),
  sim: (c, valor) => el("input", { type: "checkbox", checked: Boolean(valor) }),
  arquivo: () => el("input", { type: "file", accept: api.ARQUIVOS_ACEITOS }),
  foto: () => el("input", { type: "file", accept: api.FOTOS_ACEITAS }),
  longo: (c, valor) => el("textarea", { value: valor ?? "", rows: 3, maxLength: 1000 }),
  lista: (c, valor) => el("textarea", { value: (valor ?? []).join("\n"), rows: 3, maxLength: 2000 }),
  opcoes: (c, valor) => {
    // Um valor antigo que não está na lista continua aparecendo.
    const opcoes = c.opcoes.map((o) => (Array.isArray(o) ? o : [o, o]));
    if (valor && !opcoes.some(([v]) => v === valor)) opcoes.push([valor, valor]);
    const lista = el("select", {}, ...(c.opcional ? [new Option("Não informado", "")] : []), ...opcoes.map(([v, t]) => new Option(t, v)));
    if (valor != null) lista.value = valor;
    return lista;
  },
};
const LER = {
  valor: (e) => (e.value.trim() ? lerValor(e.value) : null),
  telefone: (e) => (e.value.trim() ? lerTelefone(e.value) : null),
  numero: (e) => (e.value ? Number(e.value) : null),
  data: (e) => e.value || null,
  link: (e) => e.value.trim() || null,
  sim: (e) => e.checked,
  arquivo: (e) => e.files[0] ?? null,
  foto: (e) => e.files[0] ?? null,
  lista: (e) => e.value.split("\n").map((t) => t.trim()).filter(Boolean),
};

/**
 * Abre a janela de cadastro. `campos`: { nome, rotulo, tipo, opcional, opcoes, nota, extra }.
 * Os `extra` ficam recolhidos em "Mais detalhes" e precisam ser opcionais.
 * `aoMudar` recebe as entradas por nome e a que mudou, para um campo depender do outro.
 * Só fecha quando `salvar` termina bem; o erro aparece na própria janela.
 */
export function abrirFormulario({ titulo, campos, valores = {}, salvar, aoMudar }) {
  const janela = $("formulario");
  const entradas = campos.map((c) => {
    const e = CAMPOS[c.tipo](c, valores[c.nome]);
    e.required = !c.opcional && c.tipo !== "sim";
    return e;
  });
  const rotulos = campos.map((c, i) => el("label", { className: c.tipo === "sim" ? "marcar" : "" },
      ...(c.tipo === "sim" ? [entradas[i], c.rotulo] : [c.opcional ? `${c.rotulo} (opcional)` : c.rotulo, entradas[i]]),
      ...(c.nota ? [el("small", {}, c.nota)] : [])));
  const extras = rotulos.filter((r, i) => campos[i].extra);
  const form = el("form", {},
    el("h2", {}, titulo),
    ...rotulos.filter((r, i) => !campos[i].extra),
    ...(extras.length ? [el("details", {}, el("summary", {}, "Mais detalhes"), ...extras)] : []),
    el("p", { className: "aviso", role: "alert" }),
    el("div", { className: "acoes" }, el("button", { className: "principal" }, "Salvar"),
      el("button", { type: "button", onclick: () => janela.close() }, "Cancelar")));
  aoEnviar(form, async () => {
    const dados = Object.fromEntries(campos.map((c, i) =>
      [c.nome, (LER[c.tipo] ?? ((e) => e.value.trim()))(entradas[i])]));
    await salvar(dados);
    janela.close();
  });
  if (aoMudar) {
    const porNome = Object.fromEntries(campos.map((c, i) => [c.nome, entradas[i]]));
    form.addEventListener("input", (evento) => aoMudar(porNome, evento.target));
    aoMudar(porNome);
  }
  janela.replaceChildren(form);
  janela.showModal();
}

/** Para usar em `aoMudar`: um campo escondido fica desligado, para não travar o envio. */
export const mostrarCampo = (entrada, sim, obrigatorio = true) => {
  entrada.closest("label").hidden = !sim;
  entrada.disabled = !sim;
  entrada.required = sim && obrigatorio;
};

export const CAMPO_COMPROVANTE = { nome: "arquivo", rotulo: "Comprovante", tipo: "arquivo", opcional: true, nota: "PDF ou foto, até 10 MB." };

export function verComprovante(caminho, descricao = "Ver comprovante") {
  if (!caminho) return el("span", { className: "fraco" }, "Sem arquivo");
  return botao("Ver", async () => {
    // A aba abre já no clique; depois de esperar o servidor, o navegador bloquearia.
    const aba = window.open("", "_blank");
    try {
      const link = await api.linkDoComprovante(caminho);
      if (aba) {
        aba.opener = null;
        aba.location.replace(link);
      } else location.assign(link);
    } catch (e) {
      aba?.close();
      throw e;
    }
  }, { ariaLabel: descricao });
}

/** Barras de valor por grupo, da maior para a menor. */
export function barras(id, linhas, grupo, campo) {
  const totais = Map.groupBy(linhas, grupo);
  const itens = [...totais].map(([nome, l]) => [nome, somar(l, campo)]).sort((a, b) => b[1] - a[1]);
  const maior = Math.max(1, ...itens.map(([, v]) => v));
  $(id).replaceChildren(...itens.map(([nome, valor]) => {
    const barra = el("i");
    barra.style.width = `${(valor / maior) * 100}%`;
    return el("li", {}, el("span", {}, nome), el("b", {}, reais(valor)), el("div", {}, barra));
  }));
}
