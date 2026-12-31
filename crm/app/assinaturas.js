// Aba Assinaturas: recorrências, com uma parcela por mês ou ano, e compras, com um pagamento só.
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
const valorDe = (a) => (a.parcelas ? reais(a.valor) : `${reais(a.valor)} ${PERIODOS[a.periodo]}`);
const vezes = (a) => (a.parcelas === 1 ? "À vista" : `${a.parcelas}x no crédito`);
const duracao = (meses) => (meses % 12 ? contar(meses, "mês", "meses") : contar(meses / 12, "ano", "anos"));

/** Uma compra tem um pagamento só, que acompanha o que mudar no cadastro. Sem comprovante, não está paga. */
async function pagarCompra(c, pago, arquivo) {
  if (!pago && !arquivo) return;
  await api.comComprovante(arquivo, pago?.comprovante, (comprovante) => api.salvar("pagamentos", {
    tipo: "assinatura", assinatura_id: c.id, valor: c.valor, pago_em: c.primeiro_vencimento, vencimento: c.primeiro_vencimento,
    cartao: c.cartao, bandeira: c.bandeira, final: c.final, comprovante,
  }, pago?.id));
}

function anexar(c) {
  abrirFormulario({
    titulo: `Comprovante de ${c.nome}`,
    campos: [{ ...CAMPO_COMPROVANTE, opcional: false }],
    salvar: async ({ arquivo }) => {
      await pagarCompra(c, c.pagos[0], arquivo);
      await carregar();
    },
  });
}

function editar(a) {
  let id = a?.id;
  const comprovante = a?.parcelas && a.pagos[0]?.comprovante;
  abrirFormulario({
    titulo: a ? "Editar assinatura" : "Adicionar assinatura",
    campos: [
      { nome: "nome", rotulo: "Nome", tipo: "texto", nota: "Por exemplo: domínio, hospedagem ou o nome da IA." },
      { nome: "periodo", rotulo: "Tipo de pagamento", tipo: "opcoes", opcoes: [["mensal", "Recorrência, todo mês"], ["anual", "Recorrência, todo ano"], ["compra", "Compra parcelada ou à vista"]] },
      { nome: "descricao", rotulo: "O que foi comprado", tipo: "texto", opcional: true, nota: "Por exemplo: qual hospedagem e qual plano." },
      { nome: "parcelas", rotulo: "Quantidade de parcelas", tipo: "numero", maximo: 120, nota: "Pagou de uma vez? Coloque 1." },
      { nome: "valor", rotulo: "Valor de cada cobrança", tipo: "valor" },
      { nome: "primeiro_vencimento", rotulo: "Primeiro vencimento", tipo: "data" },
      { nome: "ultimo_vencimento", rotulo: "Último vencimento", tipo: "data", nota: "Todas as parcelas até esta data são criadas sozinhas." },
      { nome: "duracao_meses", rotulo: "Duração", tipo: "opcoes", opcional: true, opcoes: [1, 3, 6, 12, 24, 36, 48, 60, 120].map((m) => [String(m), duracao(m)]) },
      ...CAMPOS_CARTAO,
      { nome: "dia_vencimento", rotulo: "Dia do vencimento da fatura", tipo: "numero", maximo: 31, opcional: true },
      { ...CAMPO_COMPROVANTE, nota: comprovante ? "Escolha um arquivo só se quiser trocar o atual." : "A compra só aparece como paga com o comprovante." },
      ...(a ? [{ nome: "ativa", rotulo: "Continua ativa", tipo: "sim" }] : []),
    ],
    valores: a ? { ...a, periodo: a.parcelas ? "compra" : a.periodo, parcelas: a.parcelas ?? 1 } : { parcelas: 1 },
    aoMudar: (campo) => {
      const compra = campo.periodo.value === "compra";
      mostrarCampo(campo.parcelas, compra, true);
      mostrarCampo(campo.ultimo_vencimento, !compra, true);
      for (const nome of ["descricao", "duracao_meses", "dia_vencimento", "arquivo"]) mostrarCampo(campo[nome], compra, false);
      campo.valor.closest("label").firstChild.data = compra ? "Valor total" : "Valor de cada cobrança";
      campo.primeiro_vencimento.closest("label").firstChild.data = compra ? "Data de aquisição" : "Primeiro vencimento";
    },
    salvar: async ({ arquivo, ...dados }) => {
      const compra = dados.periodo === "compra";
      const nova = {
        ...dados,
        periodo: compra ? "mensal" : dados.periodo,
        parcelas: compra ? dados.parcelas : null,
        ultimo_vencimento: compra ? null : dados.ultimo_vencimento,
        duracao_meses: dados.duracao_meses || null,
      };
      const datas = compra ? [] : vencimentos(nova);
      if (!compra && !datas.length) throw new Error("O último vencimento está antes do primeiro.");
      if (!(compra && a?.parcelas) && a?.pagos.some((p) => !datas.includes(p.vencimento))) {
        throw new Error("Com esta mudança, um pagamento já registrado sairia da lista. Exclua o pagamento antes.");
      }
      // Se o comprovante falhar depois, a segunda tentativa corrige o mesmo cadastro.
      const gravada = await api.salvar("assinaturas", nova, id);
      id = gravada.id;
      if (compra) await pagarCompra(gravada, a?.pagos[0], arquivo);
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
  if (!(await confirmar("Excluir a assinatura?", `${a.nome}, ${valorDe(a)}.${a.parcelas && a.pagos.length ? " O comprovante também é apagado." : ""}`, "Excluir"))) return;
  for (const p of a.parcelas ? a.pagos : []) {
    await api.apagar("pagamentos", p.id);
    if (p.comprovante) await api.apagarComprovante(p.comprovante);
  }
  try {
    await api.apagar("assinaturas", a.id);
  } catch (e) {
    throw e.codigo === "23503" ? new Error(`${a.nome} já tem pagamentos registrados. Em Editar, desmarque "Continua ativa" para guardar o histórico.`) : e;
  }
  await carregar();
}

function parcelasDe(a) {
  const pagoEm = Object.fromEntries(a.pagos.map((p) => [p.vencimento, p]));
  return vencimentos(a).map((dia, i, datas) => ({ dia, pago: pagoEm[dia], numero: `${i + 1}/${datas.length}` }))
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

function detalhesDaCompra(c) {
  const comprovante = c.pagos[0]?.comprovante;
  return el("dl", {}, ...[
    ["O que foi comprado", c.descricao || "Não informado"],
    ["Parcelas", c.parcelas === 1 ? "À vista" : `${c.parcelas}x de ${reais(c.valor / c.parcelas)}`],
    ["Cartão", nomeDoCartao(c)],
    ["Vencimento da fatura", c.dia_vencimento ? `Todo dia ${c.dia_vencimento}` : "Não informado"],
    ["Data de aquisição", data(c.primeiro_vencimento)],
    ["Duração", c.duracao_meses ? duracao(c.duracao_meses) : "Não informada"],
    ["Comprovante", comprovante ? verComprovante(comprovante, `Ver comprovante de ${c.nome}`)
      : botao("Anexar comprovante", () => anexar(c), { className: "editar", ariaLabel: `Anexar comprovante de ${c.nome}` })],
  ].flatMap(([titulo, valor]) => [el("dt", {}, titulo), el("dd", {}, valor)]));
}

function situacao({ ativa, parcelas, pagos, proxima }) {
  if (!ativa) return selo("Encerrada", "fraco");
  if (parcelas) return pagos[0]?.comprovante ? selo("Paga", "bom") : selo("Falta o comprovante", "espera");
  if (!proxima) return selo("Tudo pago", "bom");
  return proxima.dia < hoje() ? selo(`Venceu em ${data(proxima.dia)}`, "ruim") : el("span", {}, `Vence em ${data(proxima.dia)}`);
}

function bloco(a) {
  const total = a.lista.length;
  return el("details", { id: `assinatura-${a.id}`, className: "bloco assinatura" },
    el("summary", {},
      el("b", {}, a.nome),
      el("span", {}, a.parcelas ? vezes(a) : `${a.pagos.length}/${total} ${total === 1 ? "paga" : "pagas"}`),
      situacao(a),
      el("span", {}, valorDe(a))),
    a.parcelas ? detalhesDaCompra(a) : el("table", { className: "cartoes" },
      el("thead", {}, el("tr", {}, ...["Parcela", "Vencimento", "Valor", "Cartão", "Situação", "Comprovante"].map((t) => el("th", { className: t === "Valor" ? "n" : "" }, t)),
        el("th", {}, el("span", { className: "oculto" }, "Ações")))),
      el("tbody", { id: `parcelas-${a.id}` })),
    el("div", { className: "acoes" }, botao("Editar assinatura", () => editar(a)), botao("Excluir assinatura", () => excluir(a), { className: "perigo" })));
}

export async function carregar() {
  const [lidas, pagamentos] = await Promise.all([
    api.ler("assinaturas?select=*&order=nome,id"),
    api.ler("pagamentos?select=*&tipo=eq.assinatura&order=vencimento,id"),
  ]);
  const assinaturas = lidas.map((a) => {
    const comPagos = { ...a, pagos: pagamentos.filter((p) => p.assinatura_id === a.id) };
    const lista = a.parcelas ? [] : parcelasDe(comPagos);
    return { ...comPagos, lista, proxima: lista.find((p) => !p.pago) };
  });
  const renovam = assinaturas.filter((a) => a.ativa && !a.parcelas);
  const [primeira] = assinaturas.filter((a) => a.proxima).sort((a, b) => a.proxima.dia.localeCompare(b.proxima.dia));
  const ano = hoje().slice(0, 4);
  const doAno = pagamentos.filter((p) => p.pago_em.startsWith(ano));
  $("assinaturas-resumo").replaceChildren(
    cartao("Custo por mês", reais(renovam.reduce((total, a) => total + a.valor / (a.periodo === "anual" ? 12 : 1), 0)), "Só as recorrências. As anuais entram divididas por 12"),
    cartao("Próximo vencimento", primeira ? data(primeira.proxima.dia) : "Nenhum", primeira?.nome ?? ""),
    cartao(`Pago em ${ano}`, reais(somar(doAno, "valor")), contar(doAno.length, "pagamento", "pagamentos")),
  );
  const abertas = [...document.querySelectorAll(".assinatura[open]")].map((d) => d.id);
  $("assinaturas-lista").replaceChildren(...(assinaturas.length ? assinaturas.map(bloco)
    : [el("p", { className: "fraco" }, "Nenhuma assinatura ainda. Comece pelo domínio, pela hospedagem e pelas IAs.")]));
  for (const id of abertas) if ($(id)) $(id).open = true;
  for (const a of assinaturas) if (!a.parcelas) preencher(`parcelas-${a.id}`, a.lista.map((p) => linhaDaParcela(a, p)), "Nenhum pagamento registrado.");
}

$("nova-assinatura").addEventListener("click", () => editar());
