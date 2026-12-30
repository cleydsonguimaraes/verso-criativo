// Aba MEI: limite de faturamento do ano e pagamentos do DAS.
import * as api from "./api.js";
import {
  $, CAMPO_COMPROVANTE, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, el, hoje, linha, mes, numero,
  preencher, reais, selo, somar, verComprovante,
} from "./tela.js";

const ORIGENS = { vendas: "Vendas da Verso Criativo", "shopee-1": "Comissões da Shopee", "shopee-2": "Comissões da Shopee (conta nova)", "mercado-livre": "Comissões do Mercado Livre" };

/** Vence no dia 20 do mês seguinte. Se cair no fim de semana, passa para a segunda. */
export function vencimento(competencia) {
  const [ano, mesDoAno] = competencia.split("-").map(Number);
  const dia = new Date(Date.UTC(ano, mesDoAno, 20));
  const semana = dia.getUTCDay();
  dia.setUTCDate(20 + (semana === 6 ? 2 : semana === 0 ? 1 : 0));
  return dia.toISOString().slice(0, 10);
}

/** Primeiro dia de cada mês, da abertura do MEI até hoje, do mais novo para o mais antigo. */
function competencias({ ano, primeiro_mes }) {
  const meses = [];
  for (let m = new Date(Date.UTC(ano, primeiro_mes - 1, 1)); m.toISOString().slice(0, 7) <= hoje().slice(0, 7); m.setUTCMonth(m.getUTCMonth() + 1)) {
    meses.unshift(m.toISOString().slice(0, 10));
  }
  return meses;
}

const MANTER = "Escolha um arquivo só se quiser trocar o atual.";
const CAMPO_VALOR = { nome: "valor", rotulo: "Valor do DAS", tipo: "valor" };
const CAMPO_GUIA = { ...CAMPO_COMPROVANTE, nome: "arquivoGuia", rotulo: "DAS (boleto)" };
const CAMPO_DATA = { nome: "pago_em", rotulo: "Data do pagamento", tipo: "data" };

/** Um DAS pode ter dois arquivos: a guia para pagar e o comprovante de pago. */
function abrirDas(titulo, competencia, das, campos, valores) {
  abrirFormulario({
    titulo: `${titulo} de ${mes(competencia)}`,
    campos,
    valores,
    salvar: async ({ arquivo, arquivoGuia, ...dados }) => {
      await api.comComprovante(arquivoGuia, das?.guia, (guia) =>
        api.comComprovante(arquivo, das?.comprovante, (comprovante) =>
          api.salvar("pagamentos", { ...dados, tipo: "das", competencia, guia, comprovante }, das?.id)));
      await carregar();
    },
  });
}

const adicionar = (competencia, ultimoValor) =>
  abrirDas("DAS", competencia, null, [CAMPO_VALOR, { ...CAMPO_GUIA, opcional: false }], { valor: ultimoValor });

const pagar = (competencia, das) =>
  abrirDas("Pagamento do DAS", competencia, das, [{ ...CAMPO_VALOR, rotulo: "Valor pago" }, CAMPO_DATA, CAMPO_COMPROVANTE], { valor: das.valor });

const editar = (competencia, das) => abrirDas("DAS", competencia, das, [
  CAMPO_VALOR,
  das.guia ? { ...CAMPO_GUIA, nota: MANTER } : { ...CAMPO_GUIA, opcional: false },
  ...(das.pago_em ? [CAMPO_DATA, { ...CAMPO_COMPROVANTE, nota: das.comprovante ? MANTER : CAMPO_COMPROVANTE.nota }] : []),
], das);

async function excluir(competencia, das) {
  if (!(await confirmar("Excluir o DAS?", `DAS de ${mes(competencia)}, ${reais(das.valor)}. Os arquivos também são apagados.`, "Excluir"))) return;
  await api.apagar("pagamentos", das.id);
  for (const arquivo of [das.guia, das.comprovante]) if (arquivo) await api.apagarComprovante(arquivo);
  await carregar();
}

function mostrarLimite(anos, receitas) {
  const ano = Number(hoje().slice(0, 4));
  const atual = anos.find((a) => a.ano === ano);
  const doAno = receitas.filter((r) => r.ano === ano);
  const usado = somar(doAno.filter((r) => r.soma_no_limite), "valor");
  $("mei-ano").textContent = ano;
  preencher("mei-receitas", doAno.map((r) => linha(ORIGENS[r.origem] ?? r.origem, r.soma_no_limite ? "Sim" : "Não", numero(reais(r.valor)))), "Nenhuma receita neste ano ainda.");
  if (!atual) {
    $("mei-resumo").replaceChildren(cartao(`Usado em ${ano}`, reais(usado), "O limite deste ano ainda não foi cadastrado"));
    $("mei-barra").hidden = true;
    return;
  }
  const parte = usado / atual.limite;
  $("mei-barra").hidden = false;
  $("mei-barra").value = Math.min(1, parte);
  $("mei-resumo").replaceChildren(
    cartao(`Limite de ${ano}`, reais(atual.limite), atual.primeiro_mes > 1 ? `Proporcional a ${13 - atual.primeiro_mes} meses` : `${reais(atual.limite / 12)} por mês, em média`),
    cartao("Já usado", reais(usado), `${parte.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 })} do limite`),
    cartao("Ainda pode faturar", reais(Math.max(0, atual.limite - usado)), `Até 31/12/${ano}`),
  );
}

function mostrarDas(anos, lista) {
  const porMes = Object.fromEntries(lista.map((d) => [d.competencia, d]));
  const meses = anos.length ? competencias(anos[0]) : [];
  const faltam = meses.filter((c) => !porMes[c]?.pago_em && vencimento(c) < hoje());
  const ultimoValor = lista[0]?.valor;
  $("das-aviso").textContent = faltam.length ? `${contar(faltam.length, "mês vencido sem pagamento registrado", "meses vencidos sem pagamento registrado")} aqui.` : "";
  preencher("das", meses.map((c) => {
    const das = porMes[c];
    const vence = vencimento(c);
    const situacao = das?.pago_em ? selo(`Pago em ${data(das.pago_em)}`, "bom")
      : vence < hoje() ? selo("Falta registrar", "ruim") : selo("A vencer", "espera");
    return linha(
      el("td", { className: "nome mes" }, mes(c)), data(vence), situacao, numero(das ? reais(das.valor) : ""),
      das ? verComprovante(das.guia, "Ver DAS") : botao("Adicionar", () => adicionar(c, ultimoValor), { className: "editar", ariaLabel: `Adicionar DAS de ${mes(c)}` }),
      das?.pago_em ? verComprovante(das.comprovante) : "",
      acoes(
        // O banco também recusa pagamento sem o DAS anexado (das_exige_guia).
        ...(das?.guia && !das.pago_em ? [botao("Registrar pagamento", () => pagar(c, das))] : []),
        ...(das ? [botao("Editar", () => editar(c, das)), botao("Excluir", () => excluir(c, das), { className: "perigo" })] : []),
      ),
    );
  }), "Cadastre o ano de abertura do MEI para ver os meses.");
}

export async function carregar() {
  const [anos, receitas, das] = await Promise.all([
    api.ler("mei_anos?select=*&order=ano"),
    api.ler("mei_receitas?select=*&order=ano,origem.desc"),
    api.ler("pagamentos?select=*&tipo=eq.das&order=competencia.desc"),
  ]);
  mostrarLimite(anos, receitas);
  mostrarDas(anos, das);
}
