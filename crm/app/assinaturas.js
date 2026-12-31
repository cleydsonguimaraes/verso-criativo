// Aba Assinaturas: domínio, hospedagem, IAs e outros pagamentos que se repetem.
import * as api from "./api.js";
import {
  $, CAMPO_COMPROVANTE, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, el, hoje, lerValor, linha, mostrarCampo,
  numero, preencher, reais, selo, somar, verComprovante,
} from "./tela.js";

const PERIODOS = { mensal: "por mês", anual: "por ano" };
const PRAZO = "prazo";
const NOVO = "novo";
const BANDEIRAS = ["Visa", "Mastercard", "Elo", "American Express", "Hipercard", "Outra"];
const DURACOES = [1, 3, 6, 12, 24, 36, 48, 60, 72, 84, 96, 120];
let cartoes = [];

const duracao = (meses) => (meses % 12 ? contar(meses, "mês", "meses") : contar(meses / 12, "ano", "anos"));
const nomeDoCartao = (c) => `${c.nome}, ${c.bandeira} final ${c.final}`;

/** Mesmo dia, `meses` depois. Dia 31 vira o último dia de um mês mais curto, como no banco. */
export function somarMeses(dia, meses) {
  const [ano, mes, d] = dia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, mes + meses, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

/** Junta à assinatura o que vem dos pagamentos: parcelas pagas, próxima cobrança e fim. */
function comSituacao(a, pagamentos) {
  const pagos = pagamentos.filter((p) => p.assinatura_id === a.id).reverse();
  if (!a.parcelas) return { ...a, pagos, vence: a.proximo_vencimento };
  const faltam = Math.max(0, a.parcelas - pagos.length);
  const parcela = (i) => somarMeses(a.proximo_vencimento, i);
  return { ...a, pagos, faltam, parcela, vence: faltam ? parcela(pagos.length) : null, fim: somarMeses(a.inicio, a.duracao_meses) };
}

const CAMPOS_CARTAO = [
  { nome: "cartao_nome", rotulo: "Nome do cartão", tipo: "texto", nota: "Como você chama o cartão. Exemplo: Nubank da empresa." },
  { nome: "bandeira", rotulo: "Bandeira", tipo: "opcoes", opcoes: BANDEIRAS },
  { nome: "final", rotulo: "4 números finais", tipo: "digitos", quantos: 4, nota: "Só os 4 últimos. Não escreva o número completo em nenhum campo." },
];
const salvarCartao = ({ cartao_nome, bandeira, final }, id) => api.salvar("cartoes", { nome: cartao_nome, bandeira, final }, id);

function editarCartao(c) {
  abrirFormulario({
    titulo: c ? "Editar cartão" : "Adicionar cartão",
    campos: CAMPOS_CARTAO,
    valores: c && { ...c, cartao_nome: c.nome },
    salvar: async (dados) => {
      await salvarCartao(dados, c?.id);
      await carregar();
    },
  });
}

/** Mostra só os campos do tipo de cobrança escolhido e calcula o total das parcelas. */
function ajustar() {
  let sugerida = "";
  return (campo) => {
    const prazo = campo.cobranca.value === PRAZO;
    for (const nome of ["parcelas", "duracao_meses", "inicio", "primeira"]) mostrarCampo(campo[nome], prazo);
    mostrarCampo(campo.proxima, !prazo);
    for (const { nome } of CAMPOS_CARTAO) mostrarCampo(campo[nome], campo.cartao_id.value === NOVO);
    // A primeira parcela costuma cair no dia da contratação. Uma data escrita à mão nunca é trocada.
    if (campo.primeira.value === sugerida) campo.primeira.value = sugerida = campo.inicio.value;
    let nota = "";
    if (prazo) {
      nota = "O valor de uma parcela.";
      try {
        const [valor, vezes] = [lerValor(campo.valor.value), Number(campo.parcelas.value)];
        if (vezes) nota = `${vezes} x ${reais(valor)}: ${reais(valor * vezes)} no total.`;
      } catch { /* ainda está digitando */ }
    }
    campo.valor.closest("label").querySelector("small").textContent = nota;
  };
}

function editar(a) {
  let cartaoCriado;
  abrirFormulario({
    titulo: a ? "Editar assinatura" : "Adicionar assinatura",
    campos: [
      { nome: "nome", rotulo: "Nome", tipo: "texto", nota: "Por exemplo: domínio, hospedagem ou o nome da IA." },
      { nome: "cobranca", rotulo: "Como é cobrada", tipo: "opcoes", opcoes: [["mensal", "Renova todo mês"], ["anual", "Renova todo ano"], [PRAZO, "Prazo fechado, em parcelas"]] },
      { nome: "parcelas", rotulo: "Quantidade de parcelas", tipo: "numero", maximo: 120, nota: "Pagou de uma vez? Coloque 1." },
      { nome: "valor", rotulo: "Valor de cada cobrança", tipo: "valor", nota: " " },
      { nome: "proxima", rotulo: "Próximo vencimento", tipo: "data" },
      { nome: "duracao_meses", rotulo: "Duração da assinatura", tipo: "opcoes", opcoes: DURACOES.map((m) => [String(m), duracao(m)]) },
      { nome: "inicio", rotulo: "Data da contratação", tipo: "data", nota: "A duração conta a partir deste dia." },
      { nome: "primeira", rotulo: "Vencimento da primeira parcela", tipo: "data" },
      { nome: "cartao_id", rotulo: "Cartão", tipo: "opcoes", opcional: true, opcoes: [...cartoes.map((c) => [String(c.id), nomeDoCartao(c)]), [NOVO, "Cadastrar outro cartão"]] },
      ...CAMPOS_CARTAO,
      ...(a ? [{ nome: "ativa", rotulo: "Continua ativa", tipo: "sim" }] : []),
    ],
    valores: a ? {
      ...a, cobranca: a.parcelas ? PRAZO : a.periodo, proxima: a.proximo_vencimento, primeira: a.proximo_vencimento,
      duracao_meses: String(a.duracao_meses ?? 12), cartao_id: a.cartao_id && String(a.cartao_id),
    } : { parcelas: 1, duracao_meses: "12" },
    aoMudar: ajustar(),
    salvar: async (dados) => {
      let cartao_id = dados.cartao_id || null;
      if (cartao_id === NOVO) {
        // Se a assinatura falhar depois, a segunda tentativa corrige o mesmo cartão.
        cartaoCriado = (await salvarCartao(dados, cartaoCriado)).id;
        cartao_id = cartaoCriado;
      }
      const prazo = dados.cobranca === PRAZO;
      await api.salvar("assinaturas", {
        nome: dados.nome, valor: dados.valor, cartao_id, ativa: dados.ativa ?? true,
        periodo: prazo ? "mensal" : dados.cobranca,
        proximo_vencimento: prazo ? dados.primeira : dados.proxima,
        inicio: prazo ? dados.inicio : null,
        duracao_meses: prazo ? Number(dados.duracao_meses) : null,
        parcelas: prazo ? dados.parcelas : null,
      }, a?.id);
      await carregar();
    },
  });
}

function pagar(a) {
  abrirFormulario({
    titulo: a.parcelas ? `Registrar parcela ${a.pagos.length + 1}/${a.parcelas} de ${a.nome}` : `Registrar pagamento de ${a.nome}`,
    campos: [
      { nome: "valor", rotulo: "Valor pago", tipo: "valor" },
      { nome: "pago_em", rotulo: "Data do pagamento", tipo: "data" },
      CAMPO_COMPROVANTE,
    ],
    // Ao lançar parcelas antigas, a data mais provável é a do vencimento.
    valores: { valor: a.valor, pago_em: a.parcelas && a.vence < hoje() ? a.vence : hoje() },
    salvar: async ({ arquivo, ...dados }) => {
      await api.comComprovante(arquivo, null, (comprovante) =>
        api.funcao("pagar_assinatura", { ...dados, assinatura: a.id, comprovante }));
      await carregar();
    },
  });
}

function editarPagamento(p) {
  abrirFormulario({
    titulo: "Editar pagamento",
    campos: [
      { nome: "valor", rotulo: "Valor pago", tipo: "valor" },
      { nome: "pago_em", rotulo: "Data do pagamento", tipo: "data" },
      { ...CAMPO_COMPROVANTE, nota: p.comprovante ? "Escolha um arquivo só se quiser trocar o atual." : CAMPO_COMPROVANTE.nota },
    ],
    valores: p,
    salvar: async ({ arquivo, ...dados }) => {
      await api.comComprovante(arquivo, p.comprovante, (comprovante) => api.salvar("pagamentos", { ...dados, comprovante }, p.id));
      await carregar();
    },
  });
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

async function excluirCartao(c) {
  if (!(await confirmar("Excluir o cartão?", `${nomeDoCartao(c)}.`, "Excluir"))) return;
  try {
    await api.apagar("cartoes", c.id);
  } catch (e) {
    throw e.codigo === "23503" ? new Error("Este cartão está em uma assinatura. Troque o cartão dela antes de excluir.") : e;
  }
  await carregar();
}

const valorDe = (a) => `${reais(a.valor)} ${!a.parcelas ? PERIODOS[a.periodo] : a.parcelas === 1 ? "à vista" : "por parcela"}`;

/** Nome e cartão. A lista das parcelas só aparece ao abrir. */
function nome(a) {
  const c = cartoes.find((x) => x.id === a.cartao_id);
  const pago = el("small", {}, c ? nomeDoCartao(c) : "Cartão não informado");
  if (!a.parcelas) return el("td", { className: "nome" }, a.nome, pago);
  const parcelas = Array.from({ length: a.parcelas }, (_, i) => el("li", {}, `${i + 1}/${a.parcelas}: `,
    a.pagos[i] ? selo(`paga em ${data(a.pagos[i].pago_em)}`, "bom") : `vence em ${data(a.parcela(i))}`));
  return el("td", { className: "nome" }, el("details", {}, el("summary", {}, a.nome, pago), el("ul", { className: "compras" }, ...parcelas)));
}

function vencimento(a) {
  if (!a.ativa) return selo("Encerrada", "fraco");
  if (a.fim < hoje()) return selo(`Acabou em ${data(a.fim)}`, "ruim");
  if (!a.vence) return selo("Tudo pago", "bom");
  return a.vence < hoje() ? selo(`Venceu em ${data(a.vence)}`, "ruim") : `Vence em ${data(a.vence)}`;
}

function parcelas(a) {
  if (!a.parcelas) return a.periodo === "anual" ? "Renova todo ano" : "Renova todo mês";
  return el("td", {}, `${a.parcelas - a.faltam}/${a.parcelas} ${a.parcelas === 1 ? "paga" : "pagas"}`,
    ...(a.faltam && a.parcelas > 1 ? [el("small", {}, `Última em ${data(a.parcela(a.parcelas - 1))}`)] : []));
}

export async function carregar() {
  const [lidas, pagamentos, lidos] = await Promise.all([
    api.ler("assinaturas?select=*&order=id"),
    api.ler("pagamentos?select=*&tipo=eq.assinatura&order=pago_em.desc,id.desc"),
    api.ler("cartoes?select=*&order=nome,id"),
  ]);
  cartoes = lidos;
  const ordem = (a) => `${a.ativa ? 0 : 1}${a.vence ?? "9999"}`;
  const assinaturas = lidas.map((a) => comSituacao(a, pagamentos)).sort((a, b) => ordem(a).localeCompare(ordem(b)));
  const ativas = assinaturas.filter((a) => a.ativa);
  const porMes = ativas.filter((a) => !(a.fim < hoje())).reduce((total, a) =>
    total + (a.parcelas ? (a.valor * a.parcelas) / a.duracao_meses : a.valor / (a.periodo === "anual" ? 12 : 1)), 0);
  const parceladas = ativas.filter((a) => a.faltam);
  const ano = hoje().slice(0, 4);
  const doAno = pagamentos.filter((p) => p.pago_em.startsWith(ano));
  const proxima = ativas.find((a) => a.vence);
  $("assinaturas-resumo").replaceChildren(
    cartao("Custo por mês", reais(porMes), "O que é pago de uma vez entra dividido pelos meses que dura"),
    cartao("Próximo vencimento", proxima ? data(proxima.vence) : "Nenhum", proxima?.nome ?? ""),
    cartao("Falta pagar", reais(parceladas.reduce((total, a) => total + a.faltam * a.valor, 0)), contar(somar(parceladas, "faltam"), "parcela", "parcelas")),
    cartao(`Pago em ${ano}`, reais(somar(doAno, "valor")), contar(doAno.length, "pagamento", "pagamentos")),
  );
  preencher("assinaturas-lista", assinaturas.map((a) => linha(
    nome(a), vencimento(a), parcelas(a),
    a.parcelas ? el("td", {}, duracao(a.duracao_meses), el("small", {}, `Até ${data(a.fim)}`)) : "Até cancelar",
    numero(valorDe(a)),
    acoes(...(a.ativa && a.vence ? [botao("Registrar pagamento", () => pagar(a))] : []), botao("Editar", () => editar(a)),
      botao("Excluir", () => excluir(a), { className: "perigo" })),
  )), "Nenhuma assinatura ainda. Comece pelo domínio, pela hospedagem e pelas IAs.");

  preencher("cartoes", cartoes.map((c) => linha(
    el("td", { className: "nome" }, c.nome), c.bandeira, c.final,
    ativas.filter((a) => a.cartao_id === c.id).map((a) => a.nome).join(", ") || "Nenhuma",
    acoes(botao("Editar", () => editarCartao(c)), botao("Excluir", () => excluirCartao(c), { className: "perigo" })),
  )), "Nenhum cartão ainda. Dá para cadastrar aqui ou ao adicionar uma assinatura.");

  const porId = Object.fromEntries(assinaturas.map((a) => [a.id, a]));
  preencher("assinaturas-pagamentos", pagamentos.map((p) => {
    const a = porId[p.assinatura_id];
    const qual = a.parcelas ? `${a.nome}, parcela ${a.pagos.indexOf(p) + 1}/${a.parcelas}` : a.nome;
    return linha(
      el("td", { className: "nome" }, qual), data(p.pago_em), numero(reais(p.valor)), verComprovante(p.comprovante),
      acoes(botao("Editar", () => editarPagamento(p)), botao("Excluir", async () => {
        const depois = a.parcelas ? "A parcela volta a ficar em aberto." : "O próximo vencimento não volta sozinho.";
        if (!(await confirmar("Excluir o pagamento?", `${qual}, ${reais(p.valor)}. O comprovante também é apagado. ${depois}`, "Excluir"))) return;
        await api.apagar("pagamentos", p.id);
        if (p.comprovante) await api.apagarComprovante(p.comprovante);
        await carregar();
      }, { className: "perigo" })),
    );
  }), "Nenhum pagamento registrado ainda.");
}

$("nova-assinatura").addEventListener("click", () => editar());
$("novo-cartao").addEventListener("click", () => editarCartao());
