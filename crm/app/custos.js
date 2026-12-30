// Aba Custos: materiais e ferramentas, comprados e por comprar.
import * as api from "./api.js";
import {
  $, abrirFormulario, acoes, barras, botao, cartao, confirmar, contar, data, el, linha, numero, preencher, reais, somar,
} from "./tela.js";

const FERRAMENTAS = "Ferramentas";
const TIPOS = [
  "Papéis e filmes", "Fitas, laços e acabamento", "Colas e palitos", "Embalagem e envio",
  "Tags e displays", "Brindes e lembrancinhas", FERRAMENTAS, "Outros materiais",
];
let custos = [];

function editar(custo) {
  const cartoes = [...new Set(custos.map((c) => c.cartao).filter(Boolean))].sort();
  abrirFormulario({
    titulo: custo ? "Editar item" : "Adicionar item",
    campos: [
      { nome: "item", rotulo: "Item", tipo: "texto" },
      { nome: "tipo", rotulo: "Tipo", tipo: "opcoes", opcoes: TIPOS },
      { nome: "preco", rotulo: "Preço total", tipo: "valor" },
      { nome: "quantidade", rotulo: "Quantidade", tipo: "numero", opcional: true },
      { nome: "link", rotulo: "Link do produto", tipo: "link", opcional: true },
      { nome: "comprado", rotulo: "Já comprei", tipo: "sim" },
      { nome: "comprado_em", rotulo: "Data da compra", tipo: "data", opcional: true },
      { nome: "cartao", rotulo: "Cartão ou forma de pagamento", tipo: "texto", opcional: true, nota: cartoes.length ? `Já usados: ${cartoes.join(", ")}` : "" },
      { nome: "dia_vencimento", rotulo: "Dia do vencimento da fatura", tipo: "numero", maximo: 31, opcional: true },
      { nome: "parcelas", rotulo: "Parcelas", tipo: "numero", maximo: 48, opcional: true },
    ],
    valores: custo,
    salvar: async (dados) => {
      await api.salvar("custos", dados, custo?.id);
      await carregar();
    },
  });
}

function nome(c) {
  const partes = [c.quantidade && `${contar(c.quantidade, "unidade", "unidades")}, ${reais(c.preco / c.quantidade)} cada`, c.comprado_em && `comprado em ${data(c.comprado_em)}`];
  return el("td", { className: "nome" },
    c.link ? el("a", { href: c.link, target: "_blank", rel: "noopener noreferrer" }, c.item) : c.item,
    el("small", {}, partes.filter(Boolean).join(", ")));
}

function botoes(c) {
  return acoes(botao("Editar", () => editar(c)), botao("Excluir", async () => {
    if (!(await confirmar("Excluir o item?", `${c.item}, ${reais(c.preco)}.`, "Excluir"))) return;
    await api.apagar("custos", c.id);
    await carregar();
  }, { className: "perigo" }));
}

function pagamento(c) {
  if (!c.cartao) return "Não informado";
  const notas = [c.dia_vencimento && `vence dia ${c.dia_vencimento}`, c.parcelas > 1 && `${c.parcelas} parcelas`].filter(Boolean);
  return el("td", {}, c.cartao, el("small", {}, notas.join(", ")));
}

function mostrar() {
  const semAcento = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const busca = semAcento($("custos-busca").value.trim());
  const tipo = $("custos-tipo").value;
  const achados = custos.filter((c) => (!tipo || c.tipo === tipo) && semAcento(c.item).includes(busca));
  const comprados = achados.filter((c) => c.comprado);
  const faltam = achados.filter((c) => !c.comprado);
  $("comprados-total").textContent = `${contar(comprados.length, "item", "itens")}, ${reais(somar(comprados, "preco"))}`;
  $("faltam-total").textContent = `${contar(faltam.length, "item", "itens")}, ${reais(somar(faltam, "preco"))}`;
  preencher("comprados", comprados.map((c) => linha(nome(c), c.tipo, pagamento(c), numero(reais(c.preco)), botoes(c))), "Nenhum item aqui.");
  preencher("faltam", faltam.map((c) => linha(nome(c), c.tipo, numero(reais(c.preco)), botoes(c))), "Nenhum item aqui.");
}

export async function carregar() {
  custos = await api.ler("custos?select=*&order=preco.desc,id");
  const comprados = custos.filter((c) => c.comprado);
  const faltam = custos.filter((c) => !c.comprado);
  const ferramentas = comprados.filter((c) => c.tipo === FERRAMENTAS);
  $("custos-resumo").replaceChildren(
    cartao("Comprado", reais(somar(comprados, "preco")), contar(comprados.length, "item", "itens")),
    cartao("Em materiais", reais(somar(comprados, "preco") - somar(ferramentas, "preco")), "Papéis, fitas, colas e outros"),
    cartao("Em ferramentas", reais(somar(ferramentas, "preco")), "Equipamentos da produção"),
    cartao("Não comprado", reais(somar(faltam, "preco")), contar(faltam.length, "item", "itens")),
  );
  barras("custos-por-tipo", comprados, (c) => c.tipo, "preco");
  barras("custos-por-cartao", comprados, (c) => c.cartao || "Não informado", "preco");
  mostrar();
}

$("custos-tipo").append(...TIPOS.map((t) => new Option(t)));
for (const id of ["custos-busca", "custos-tipo"]) $(id).addEventListener("input", mostrar);
$("novo-custo").addEventListener("click", () => editar());
