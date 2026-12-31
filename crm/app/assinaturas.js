// Aba Assinaturas: domínio, hospedagem, IAs e outros pagamentos, cada um com as suas parcelas.
import * as api from "./api.js";
import { vencimentos } from "./parcelas.js";
import {
  $, CAMPO_COMPROVANTE, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, el, hoje, linha, mostrarCampo, numero,
  preencher, reais, selo, somar, verComprovante,
} from "./tela.js";

const PERIODOS = { mensal: "por mês", anual: "por ano" };
const CAMPOS_CARTAO = [
  { nome: "cartao", rotulo: "Nome do cartão", tipo: "texto", opcional: true },
  { nome: "bandeira", rotulo: "Bandeira", tipo: "opcoes", opcional: true, opcoes: ["Visa", "Mastercard", "Elo", "American Express", "Hipercard"] },
  { nome: "final", rotulo: "4 números finais do cartão", tipo: "final", opcional: true, nota: "Só os 4 últimos, nunca o número completo." },
];
const CAMPOS_PAGAMENTO = [
  { nome: "valor", rotulo: "Valor pago", tipo: "valor" },
  { nome: "pago_em", rotulo: "Data do pagamento", tipo: "data" },
  CAMPO_COMPROVANTE,
  ...CAMPOS_CARTAO.map((c) => ({ ...c, extra: true })),
];

const nomeDoCartao = (c) => [c.cartao, c.bandeira, c.final && `final ${c.final}`].filter(Boolean).join(" ") || "Não informado";
const valorDe = (a) => `${reais(a.valor)} ${!a.parcelas ? PERIODOS[a.periodo] : a.parcelas === 1 ? "à vista" : "por parcela"}`;
const duracao = (meses) => (meses % 12 ? contar(meses, "mês", "meses") : contar(meses / 12, "ano", "anos"));

function editar(a) {
  abrirFormulario({
    titulo: a ? "Editar assinatura" : "Adicionar assinatura",
    campos: [
      { nome: "nome", rotulo: "Nome", tipo: "texto", nota: "Por exemplo: domínio, hospedagem ou o nome da IA." },
      { nome: "periodo", rotulo: "Cobrança", tipo: "opcoes", opcoes: [["mensal", "Todo mês"], ["anual", "Todo ano"], ["parcelas", "Uma vez ou em parcelas"]] },
      { nome: "parcelas", rotulo: "Quantidade de parcelas", tipo: "numero", maximo: 120 },
      { nome: "valor", rotulo: "Valor de cada cobrança", tipo: "valor" },
      { nome: "primeiro_vencimento", rotulo: "Primeiro vencimento", tipo: "data" },
      { nome: "duracao_meses", rotulo: "Duração", tipo: "opcoes", opcional: true, opcoes: [1, 3, 6, 12, 24, 36, 48, 60, 120].map((m) => [String(m), duracao(m)]) },
      ...CAMPOS_CARTAO,
      ...(a ? [{ nome: "ativa", rotulo: "Continua ativa", tipo: "sim" }] : []),
    ],
    valores: a ? { ...a, periodo: a.parcelas ? "parcelas" : a.periodo, parcelas: a.parcelas ?? 1 } : { parcelas: 1 },
    aoMudar: (campo) => {
      const parcelada = campo.periodo.value === "parcelas";
      mostrarCampo(campo.parcelas, parcelada, true);
      mostrarCampo(campo.duracao_meses, parcelada, false);
    },
    salvar: async (dados) => {
      const parcelada = dados.periodo === "parcelas";
      const nova = {
        ...dados,
        periodo: parcelada ? "mensal" : dados.periodo,
        parcelas: parcelada ? dados.parcelas : null,
        duracao_meses: (parcelada && dados.duracao_meses) || null,
      };
      const pagos = a?.pagos.map((p) => p.vencimento) ?? [];
      const datas = vencimentos(nova, pagos, hoje());
      if (pagos.some((dia) => !datas.includes(dia))) {
        throw new Error("Com esta mudança, uma parcela já paga sairia da lista. Exclua o pagamento dela antes.");
      }
      await api.salvar("assinaturas", nova, a?.id);
      await carregar();
    },
  });
}

/** `pago` vazio registra a parcela que vence em `vencimento`; preenchido, corrige o pagamento. */
function pagar(a, titulo, vencimento, pago) {
  abrirFormulario({
    titulo,
    campos: CAMPOS_PAGAMENTO,
    // Ao lançar parcelas antigas, a data mais provável é a do vencimento.
    valores: pago ?? { ...a, pago_em: vencimento < hoje() ? vencimento : hoje() },
    salvar: async ({ arquivo, ...dados }) => {
      await api.comComprovante(arquivo, pago?.comprovante, (comprovante) =>
        api.salvar("pagamentos", { ...dados, comprovante, tipo: "assinatura", assinatura_id: a.id, vencimento }, pago?.id));
      await carregar();
    },
  });
}

async function excluirPagamento(titulo, pago) {
  if (!(await confirmar("Excluir o pagamento?", `${titulo}, ${reais(pago.valor)}. O comprovante também é apagado, e a parcela volta a ficar em aberto.`, "Excluir"))) return;
  await api.apagar("pagamentos", pago.id);
  if (pago.comprovante) await api.apagarComprovante(pago.comprovante);
  await carregar();
}

async function excluir(a) {
  if (!(await confirmar("Excluir a assinatura?", `${a.nome}, ${valorDe(a)}.`, "Excluir"))) return;
  try {
    await api.apagar("assinaturas", a.id);
  } catch (e) {
    throw e.codigo === "23503" ? new Error(`${a.nome} já tem pagamentos registrados. Em Editar, desmarque "Continua ativa" para guardar o histórico.`) : e;
  }
  await carregar();
}

/** As parcelas da assinatura. Na que renova, a contagem recomeça a cada ano. */
function parcelasDe(a) {
  const pagoEm = Object.fromEntries(a.pagos.map((p) => [p.vencimento, p]));
  const datas = vencimentos(a, Object.keys(pagoEm), hoje());
  const grupo = (dia) => (a.parcelas ? datas : datas.filter((d) => d.slice(0, 4) === dia.slice(0, 4)));
  return datas.map((dia) => ({ dia, pago: pagoEm[dia], numero: `${grupo(dia).indexOf(dia) + 1}/${grupo(dia).length}`, grupo: grupo(dia) }))
    .filter((p) => a.ativa || p.pago);
}

function linhaDaParcela(a, { dia, pago, numero: n }) {
  const titulo = `Parcela ${n} de ${a.nome}`;
  return linha(
    n, data(dia), numero(reais((pago ?? a).valor)), nomeDoCartao(pago ?? a),
    pago ? selo(`Paga em ${data(pago.pago_em)}`, "bom") : dia < hoje() ? selo("Vencida", "ruim") : "A vencer",
    pago ? verComprovante(pago.comprovante, `Ver comprovante: ${titulo}`) : "",
    pago ? acoes(botao("Editar", () => pagar(a, titulo, dia, pago), { ariaLabel: `Editar: ${titulo}` }),
        botao("Excluir", () => excluirPagamento(titulo, pago), { className: "perigo", ariaLabel: `Excluir: ${titulo}` }))
      : acoes(botao("Registrar pagamento", () => pagar(a, titulo, dia), { ariaLabel: `Registrar pagamento: ${titulo}` })),
  );
}

function bloco(a) {
  const { proxima } = a;
  const doGrupo = (proxima ?? a.lista.at(-1))?.grupo ?? [];
  const pagas = a.lista.filter((p) => p.pago && doGrupo.includes(p.dia)).length;
  return el("details", { id: `assinatura-${a.id}`, className: "bloco assinatura" },
    el("summary", {},
      el("b", {}, a.nome),
      el("span", {}, `${pagas}/${doGrupo.length} ${doGrupo.length === 1 ? "paga" : "pagas"}`),
      !a.ativa ? selo("Encerrada", "fraco") : !proxima ? selo("Tudo pago", "bom")
        : proxima.dia < hoje() ? selo(`Venceu em ${data(proxima.dia)}`, "ruim") : el("span", {}, `Vence em ${data(proxima.dia)}`),
      el("span", {}, valorDe(a))),
    el("table", { className: "cartoes" },
      el("thead", {}, el("tr", {}, ...["Parcela", "Vencimento", "Valor", "Cartão", "Situação", "Comprovante"].map((t) => el("th", { className: t === "Valor" ? "n" : "" }, t)),
        el("th", {}, el("span", { className: "oculto" }, "Ações")))),
      el("tbody", { id: `parcelas-${a.id}` })),
    el("div", { className: "topo" },
      el("p", { className: "fraco" }, a.duracao_meses ? `Duração: ${duracao(a.duracao_meses)}` : ""),
      el("div", { className: "acoes" }, botao("Editar assinatura", () => editar(a)), botao("Excluir assinatura", () => excluir(a), { className: "perigo" }))));
}

export async function carregar() {
  const [lidas, pagamentos] = await Promise.all([
    api.ler("assinaturas?select=*&order=nome,id"),
    api.ler("pagamentos?select=*&tipo=eq.assinatura&order=vencimento,id"),
  ]);
  const assinaturas = lidas.map((a) => {
    const comPagos = { ...a, pagos: pagamentos.filter((p) => p.assinatura_id === a.id) };
    const lista = parcelasDe(comPagos);
    return { ...comPagos, lista, proxima: lista.find((p) => !p.pago) };
  });
  const renovam = assinaturas.filter((a) => a.ativa && !a.parcelas);
  const [primeira] = assinaturas.filter((a) => a.proxima).sort((a, b) => a.proxima.dia.localeCompare(b.proxima.dia));
  const ano = hoje().slice(0, 4);
  const doAno = pagamentos.filter((p) => p.pago_em.startsWith(ano));
  $("assinaturas-resumo").replaceChildren(
    cartao("Custo por mês", reais(renovam.reduce((total, a) => total + a.valor / (a.periodo === "anual" ? 12 : 1), 0)), "Só as que renovam. As anuais entram divididas por 12"),
    cartao("Próximo vencimento", primeira ? data(primeira.proxima.dia) : "Nenhum", primeira?.nome ?? ""),
    cartao(`Pago em ${ano}`, reais(somar(doAno, "valor")), contar(doAno.length, "pagamento", "pagamentos")),
  );
  const abertas = [...document.querySelectorAll(".assinatura[open]")].map((d) => d.id);
  $("assinaturas-lista").replaceChildren(...(assinaturas.length ? assinaturas.map(bloco)
    : [el("p", { className: "fraco" }, "Nenhuma assinatura ainda. Comece pelo domínio, pela hospedagem e pelas IAs.")]));
  for (const id of abertas) if ($(id)) $(id).open = true;
  for (const a of assinaturas) preencher(`parcelas-${a.id}`, a.lista.map((p) => linhaDaParcela(a, p)), "Nenhum pagamento registrado.");
}

$("nova-assinatura").addEventListener("click", () => editar());
