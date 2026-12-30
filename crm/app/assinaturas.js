// Aba Assinaturas: domínio, hospedagem, IAs e outros pagamentos que se repetem.
import * as api from "./api.js";
import {
  $, CAMPO_COMPROVANTE, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, el, hoje, linha, numero, preencher,
  reais, selo, somar, verComprovante,
} from "./tela.js";

const PERIODOS = { mensal: "por mês", anual: "por ano" };

function editar(assinatura) {
  abrirFormulario({
    titulo: assinatura ? "Editar assinatura" : "Adicionar assinatura",
    campos: [
      { nome: "nome", rotulo: "Nome", tipo: "texto", nota: "Por exemplo: domínio, hospedagem ou o nome da IA." },
      { nome: "valor", rotulo: "Valor em reais", tipo: "valor" },
      { nome: "periodo", rotulo: "Cobrança", tipo: "opcoes", opcoes: [["mensal", "Todo mês"], ["anual", "Todo ano"]] },
      { nome: "proximo_vencimento", rotulo: "Próximo vencimento", tipo: "data" },
      ...(assinatura ? [{ nome: "ativa", rotulo: "Continua ativa", tipo: "sim" }] : []),
    ],
    valores: assinatura,
    salvar: async (dados) => {
      await api.salvar("assinaturas", dados, assinatura?.id);
      await carregar();
    },
  });
}

function pagar(assinatura) {
  abrirFormulario({
    titulo: `Registrar pagamento de ${assinatura.nome}`,
    campos: [
      { nome: "valor", rotulo: "Valor pago", tipo: "valor" },
      { nome: "pago_em", rotulo: "Data do pagamento", tipo: "data" },
      CAMPO_COMPROVANTE,
    ],
    valores: { valor: assinatura.valor, pago_em: hoje() },
    salvar: async ({ arquivo, ...dados }) => {
      await api.comComprovante(arquivo, null, (comprovante) =>
        api.funcao("pagar_assinatura", { ...dados, assinatura: assinatura.id, comprovante }));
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
  if (!(await confirmar("Excluir a assinatura?", `${a.nome}, ${reais(a.valor)} ${PERIODOS[a.periodo]}.`, "Excluir"))) return;
  try {
    await api.apagar("assinaturas", a.id);
  } catch (e) {
    throw e.codigo === "23503" ? new Error(`${a.nome} já tem pagamentos registrados. Em Editar, desmarque "Continua ativa" para guardar o histórico.`) : e;
  }
  await carregar();
}

export async function carregar() {
  const [assinaturas, pagamentos] = await Promise.all([
    api.ler("assinaturas?select=*&order=ativa.desc,proximo_vencimento,id"),
    api.ler("pagamentos?select=*&tipo=eq.assinatura&order=pago_em.desc,id.desc"),
  ]);
  const ativas = assinaturas.filter((a) => a.ativa);
  const porMes = ativas.reduce((total, a) => total + Number(a.valor) / (a.periodo === "anual" ? 12 : 1), 0);
  const ano = hoje().slice(0, 4);
  const doAno = pagamentos.filter((p) => p.pago_em.startsWith(ano));
  $("assinaturas-resumo").replaceChildren(
    cartao("Custo por mês", reais(porMes), "As anuais entram divididas por 12"),
    cartao("Próximo vencimento", ativas[0] ? data(ativas[0].proximo_vencimento) : "Nenhum", ativas[0]?.nome ?? "Adicione a primeira assinatura"),
    cartao(`Pago em ${ano}`, reais(somar(doAno, "valor")), contar(doAno.length, "pagamento", "pagamentos")),
  );
  preencher("assinaturas-lista", assinaturas.map((a) => linha(
    el("td", { className: "nome" }, a.nome),
    !a.ativa ? selo("Encerrada", "fraco")
      : a.proximo_vencimento < hoje() ? selo(`Venceu em ${data(a.proximo_vencimento)}`, "ruim")
      : `Vence em ${data(a.proximo_vencimento)}`,
    numero(`${reais(a.valor)} ${PERIODOS[a.periodo]}`),
    acoes(...(a.ativa ? [botao("Registrar pagamento", () => pagar(a))] : []), botao("Editar", () => editar(a)),
      botao("Excluir", () => excluir(a), { className: "perigo" })),
  )), "Nenhuma assinatura ainda. Comece pelo domínio, pela hospedagem e pelas IAs.");

  const nomes = Object.fromEntries(assinaturas.map((a) => [a.id, a.nome]));
  preencher("assinaturas-pagamentos", pagamentos.map((p) => linha(
    el("td", { className: "nome" }, nomes[p.assinatura_id]), data(p.pago_em), numero(reais(p.valor)), verComprovante(p.comprovante),
    acoes(botao("Editar", () => editarPagamento(p)), botao("Excluir", async () => {
      if (!(await confirmar("Excluir o pagamento?", `${nomes[p.assinatura_id]}, ${reais(p.valor)}. O comprovante também é apagado. O próximo vencimento não volta sozinho.`, "Excluir"))) return;
      await api.apagar("pagamentos", p.id);
      if (p.comprovante) await api.apagarComprovante(p.comprovante);
      await carregar();
    }, { className: "perigo" })),
  )), "Nenhum pagamento registrado ainda.");
}

$("nova-assinatura").addEventListener("click", () => editar());
