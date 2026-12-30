// Aba Vendas: o que a Verso Criativo vendeu, por forma de venda.
import * as api from "./api.js";
import {
  $, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, el, hoje, linha, numero, preencher, reais, selo, somar,
} from "./tela.js";

const FORMAS = {
  diretas: { canais: ["Boca a boca", "Instagram", "WhatsApp"], vazia: "Nenhuma venda direta lançada." },
  shopee: { canais: ["Loja Shopee"], vazia: "Nenhuma venda na loja da Shopee até agora." },
  site: { canais: ["Site"], vazia: "Nenhuma venda pelo site até agora." },
};
let vendas = [];
let forma = "diretas";

const CAMPOS = [
  { nome: "data", rotulo: "Data", tipo: "data" },
  { nome: "produto", rotulo: "Produto", tipo: "texto" },
  { nome: "quantidade", rotulo: "Quantidade", tipo: "numero" },
  { nome: "valor", rotulo: "Valor total", tipo: "valor" },
  { nome: "canal", rotulo: "Por onde vendeu", tipo: "opcoes", opcoes: Object.values(FORMAS).flatMap((f) => f.canais) },
  { nome: "cliente", rotulo: "Cliente", tipo: "texto", opcional: true },
  { nome: "forma_pagamento", rotulo: "Forma de pagamento", tipo: "opcoes", opcional: true, opcoes: ["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Boleto"] },
  { nome: "pago", rotulo: "Já foi pago", tipo: "sim" },
];

function editar(venda) {
  abrirFormulario({
    titulo: venda ? "Editar venda" : "Lançar venda",
    campos: CAMPOS,
    valores: venda ?? { data: hoje(), quantidade: 1, canal: FORMAS[forma].canais[0], pago: true },
    salvar: async (dados) => {
      await api.salvar("vendas", dados, venda?.id);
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
    data(v.data), v.canal, v.cliente || "Não informado", v.forma_pagamento || "Não informado",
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
  vendas = await api.ler("vendas?select=*&order=data.desc,id.desc");
  mostrar();
}

for (const b of $("formas").children) {
  b.addEventListener("click", () => {
    forma = b.dataset.forma;
    mostrar();
  });
}
$("nova-venda").addEventListener("click", () => editar());
