// Aba Clientes: quem compra da Verso Criativo e o que já comprou.
import * as api from "./api.js";
import {
  $, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, el, linha, numero, preencher, reais, selo, semAcento, somar, telefone,
} from "./tela.js";

let clientes = [];

export const CAMPO_WHATSAPP = { nome: "whatsapp", rotulo: "WhatsApp", tipo: "telefone", opcional: true };

/** Cria ou altera um cliente. Devolve o que ficou gravado. */
export async function salvarCliente(dados, id) {
  try {
    return await api.salvar("clientes", dados, id);
  } catch (e) {
    throw e.codigo === "23505" ? new Error("Já existe um cliente com este WhatsApp.") : e;
  }
}

function editar(cliente) {
  abrirFormulario({
    titulo: cliente ? "Editar cliente" : "Adicionar cliente",
    campos: [
      { nome: "nome", rotulo: "Nome", tipo: "texto" },
      CAMPO_WHATSAPP,
      { nome: "observacoes", rotulo: "Observações", tipo: "longo", opcional: true, nota: "Exemplo: preferências, datas de festa, endereço de entrega." },
    ],
    valores: cliente,
    salvar: async (dados) => {
      await salvarCliente(dados, cliente?.id);
      await carregar();
    },
  });
}

async function excluir(c) {
  if (!(await confirmar("Excluir o cliente?", `${c.nome}. O WhatsApp e as observações também são apagados.`, "Excluir"))) return;
  try {
    await api.apagar("clientes", c.id);
  } catch (e) {
    throw e.codigo === "23503" ? new Error(`${c.nome} tem vendas registradas e não pode ser excluído. Você pode mudar os dados em Editar.`) : e;
  }
  await carregar();
}

/** O histórico e as observações só aparecem ao abrir o nome. */
function nome(c) {
  if (!c.vendas.length && !c.observacoes) return el("td", { className: "nome" }, c.nome);
  return el("td", { className: "nome" }, el("details", {}, el("summary", {}, c.nome),
    c.observacoes ? el("p", { className: "fraco" }, c.observacoes) : "",
    el("ul", { className: "compras" }, ...c.vendas.map((v) => el("li", {},
      `${data(v.data)}: ${v.produto}, ${reais(v.valor)} `, v.pago ? selo("Pago", "bom") : selo("Em aberto", "espera"))))));
}

function mostrar() {
  const busca = semAcento($("clientes-busca").value.trim());
  const numeros = busca.replace(/\D/g, "");
  const achados = clientes.filter((c) => semAcento(c.nome).includes(busca) || (numeros && c.whatsapp?.includes(numeros)));
  $("clientes-contagem").textContent = contar(achados.length, "cliente", "clientes");
  preencher("clientes-lista", achados.map((c) => linha(
    nome(c),
    c.whatsapp
      ? el("a", { href: `https://wa.me/${c.whatsapp}`, target: "_blank", rel: "noopener noreferrer", ariaLabel: `Abrir o WhatsApp de ${c.nome}` }, telefone(c.whatsapp))
      : "Não informado",
    c.vendas.length ? el("td", {}, contar(c.vendas.length, "compra", "compras"), el("small", {}, `última em ${data(c.vendas[0].data)}`)) : "Nenhuma",
    numero(reais(somar(c.vendas, "valor"))),
    acoes(botao("Editar", () => editar(c)), botao("Excluir", () => excluir(c), { className: "perigo" })),
  )), "Nenhum cliente aqui.");
}

export async function carregar() {
  clientes = await api.ler("clientes?select=*,vendas(data,produto,valor,pago)&vendas.order=data.desc,id.desc&order=nome,id");
  const abertas = clientes.flatMap((c) => c.vendas).filter((v) => !v.pago);
  $("clientes-resumo").replaceChildren(
    cartao("Clientes", String(clientes.length)),
    cartao("Compraram mais de uma vez", String(clientes.filter((c) => c.vendas.length > 1).length)),
    cartao("A receber", reais(somar(abertas, "valor")), contar(abertas.length, "venda em aberto", "vendas em aberto")),
  );
  mostrar();
}

$("clientes-busca").addEventListener("input", mostrar);
$("novo-cliente").addEventListener("click", () => editar());
