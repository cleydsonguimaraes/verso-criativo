// Aba Vendas: o que a Verso Criativo vendeu, por forma de venda.
import * as api from "./api.js";
import { CAMPO_WHATSAPP, salvarCliente } from "./clientes.js";
import {
  $, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, el, hoje, linha, numero, preencher, reais, selo, somar,
} from "./tela.js";

const FORMAS = {
  diretas: { canais: ["Boca a boca", "Instagram", "WhatsApp"], vazia: "Nenhuma venda direta lançada." },
  shopee: { canais: ["Loja Shopee"], vazia: "Nenhuma venda na loja da Shopee até agora." },
  site: { canais: ["Site"], vazia: "Nenhuma venda pelo site até agora." },
};
let vendas = [];
let clientes = [];
let produtos = [];
let forma = "diretas";

const NOVO = "novo";
const OUTRO = "outro";

function campos(venda) {
  // Um produto fora de venda só aparece na venda que já é dele.
  const aVenda = produtos.filter((p) => p.ativo || p.id === venda?.produto_id);
  return [
    { nome: "data", rotulo: "Data", tipo: "data" },
    { nome: "cliente_id", rotulo: "Cliente", tipo: "opcoes", opcional: true, opcoes: [[NOVO, "Cadastrar cliente novo"], ...clientes.map((c) => [String(c.id), c.nome])] },
    { nome: "cliente_nome", rotulo: "Nome do cliente", tipo: "texto" },
    { ...CAMPO_WHATSAPP, rotulo: "WhatsApp do cliente" },
    { nome: "produto_id", rotulo: "Produto", tipo: "opcoes", opcoes: [...aVenda.map((p) => [String(p.id), p.nome]), [OUTRO, "Outro, fora do catálogo"]] },
    { nome: "produto", rotulo: "O que foi vendido", tipo: "texto" },
    { nome: "quantidade", rotulo: "Quantidade", tipo: "numero" },
    { nome: "valor", rotulo: "Valor total", tipo: "valor" },
    { nome: "canal", rotulo: "Por onde vendeu", tipo: "opcoes", opcoes: Object.values(FORMAS).flatMap((f) => f.canais) },
    { nome: "forma_pagamento", rotulo: "Forma de pagamento", tipo: "opcoes", opcional: true, opcoes: ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Boleto"] },
    { nome: "pago", rotulo: "Já foi pago", tipo: "sim" },
  ];
}

const mostrarCampo = (entrada, sim, obrigatorio) => {
  entrada.closest("label").hidden = !sim;
  entrada.required = sim && obrigatorio;
};

/** Mostra só os campos que valem para a escolha e sugere o valor pelo preço do catálogo. */
function ajustar() {
  let sugerido = "";
  return (campo, mudou) => {
    mostrarCampo(campo.cliente_nome, campo.cliente_id.value === NOVO, true);
    mostrarCampo(campo.whatsapp, campo.cliente_id.value === NOVO, false);
    mostrarCampo(campo.produto, campo.produto_id.value === OUTRO, true);
    if (mudou !== campo.produto_id && mudou !== campo.quantidade) return;
    // Um valor escrito à mão nunca é trocado.
    if (campo.valor.value !== sugerido) return;
    const preco = produtos.find((p) => String(p.id) === campo.produto_id.value)?.preco;
    sugerido = preco == null ? "" : (preco * Number(campo.quantidade.value)).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
    campo.valor.value = sugerido;
  };
}

function editar(venda) {
  let clienteCriado;
  const valores = venda
    ? { ...venda, cliente_id: venda.cliente_id && String(venda.cliente_id), produto_id: venda.produto_id ? String(venda.produto_id) : OUTRO }
    : { data: hoje(), quantidade: 1, canal: FORMAS[forma].canais[0], pago: true, produto_id: "" };
  abrirFormulario({
    titulo: venda ? "Editar venda" : "Lançar venda",
    campos: campos(venda),
    valores,
    aoMudar: ajustar(),
    salvar: async ({ cliente_nome, whatsapp, ...dados }) => {
      if (dados.cliente_id === NOVO) {
        // Se a venda falhar depois, a segunda tentativa corrige o mesmo cliente.
        clienteCriado = (await salvarCliente({ nome: cliente_nome, whatsapp }, clienteCriado)).id;
        dados.cliente_id = clienteCriado;
      }
      const produto = produtos.find((p) => String(p.id) === dados.produto_id);
      await api.salvar("vendas", {
        ...dados,
        cliente_id: dados.cliente_id || null,
        produto_id: produto?.id ?? null,
        produto: produto?.nome ?? dados.produto,
      }, venda?.id);
      await carregar();
    },
  });
}

function mostrar() {
  for (const b of $("formas").children) b.setAttribute("aria-pressed", b.dataset.forma === forma);
  // Canal fora da lista conta como venda direta, para nenhuma venda sumir da tela.
  const formaDe = (v) => Object.keys(FORMAS).find((f) => FORMAS[f].canais.includes(v.canal)) ?? "diretas";
  const daForma = vendas.filter((v) => formaDe(v) === forma);
  const pagas = daForma.filter((v) => v.pago);
  const abertas = daForma.filter((v) => !v.pago);
  $("vendas-resumo").replaceChildren(
    cartao("Vendido", reais(somar(daForma, "valor")), contar(daForma.length, "venda", "vendas")),
    cartao("Recebido", reais(somar(pagas, "valor")), "Já pago"),
    cartao("A receber", reais(somar(abertas, "valor")), contar(abertas.length, "venda em aberto", "vendas em aberto")),
  );
  preencher("vendas-lista", daForma.map((v) => linha(
    el("td", { className: "nome" }, v.produto, el("small", {}, contar(v.quantidade, "unidade", "unidades"))),
    data(v.data), v.canal, v.clientes?.nome ?? "Não informado", v.forma_pagamento || "Não informado",
    v.pago ? selo("Pago", "bom") : selo("Em aberto", "espera"),
    numero(reais(v.valor)),
    acoes(botao("Editar", () => editar(v)), botao("Excluir", async () => {
      if (!(await confirmar("Excluir a venda?", `${v.produto}, ${reais(v.valor)}.`, "Excluir"))) return;
      await api.apagar("vendas", v.id);
      await carregar();
    }, { className: "perigo" })),
  )), FORMAS[forma].vazia);
}

export async function carregar() {
  [vendas, clientes, produtos] = await Promise.all([
    api.ler("vendas?select=*,clientes(nome)&order=data.desc,id.desc"),
    api.ler("clientes?select=id,nome&order=nome,id"),
    api.ler("produtos?select=id,nome,preco,ativo&order=nome,id"),
  ]);
  mostrar();
}

for (const b of $("formas").children) {
  b.addEventListener("click", () => {
    forma = b.dataset.forma;
    mostrar();
  });
}
$("nova-venda").addEventListener("click", () => editar());
