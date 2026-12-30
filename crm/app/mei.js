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

function registrar(competencia, pagamento, ultimoValor) {
  abrirFormulario({
    titulo: `DAS de ${mes(competencia)}`,
    campos: [
      { nome: "valor", rotulo: "Valor pago", tipo: "valor" },
      { nome: "pago_em", rotulo: "Data do pagamento", tipo: "data" },
      { ...CAMPO_COMPROVANTE, nota: pagamento?.comprovante ? "Escolha um arquivo só se quiser trocar o atual." : CAMPO_COMPROVANTE.nota },
    ],
    valores: pagamento ?? { valor: ultimoValor },
    salvar: async ({ arquivo, ...dados }) => {
      await api.comComprovante(arquivo, pagamento?.comprovante, (comprovante) =>
        api.salvar("pagamentos", { ...dados, tipo: "das", competencia, comprovante }, pagamento?.id));
      await carregar();
    },
  });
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

function mostrarDas(anos, pagamentos) {
  const porMes = Object.fromEntries(pagamentos.map((p) => [p.competencia, p]));
  const meses = anos.length ? competencias(anos[0]) : [];
  const faltam = meses.filter((c) => !porMes[c] && vencimento(c) < hoje());
  $("das-aviso").textContent = faltam.length ? `${contar(faltam.length, "mês vencido sem pagamento registrado", "meses vencidos sem pagamento registrado")} aqui.` : "";
  preencher("das", meses.map((c) => {
    const p = porMes[c];
    const vence = vencimento(c);
    return linha(
      el("td", { className: "nome mes" }, mes(c)), data(vence),
      p ? selo(`Pago em ${data(p.pago_em)}`, "bom") : vence < hoje() ? selo("Falta registrar", "ruim") : selo("A vencer", "espera"),
      numero(p ? reais(p.valor) : ""), p ? verComprovante(p.comprovante) : "",
      p ? acoes(botao("Editar", () => registrar(c, p)), botao("Excluir", async () => {
        if (!(await confirmar("Excluir o pagamento?", `DAS de ${mes(c)}, ${reais(p.valor)}. O comprovante também é apagado.`, "Excluir"))) return;
        await api.apagar("pagamentos", p.id);
        if (p.comprovante) await api.apagarComprovante(p.comprovante);
        await carregar();
      }, { className: "perigo" }))
        : acoes(botao("Registrar pagamento", () => registrar(c, null, pagamentos[0]?.valor))),
    );
  }), "Cadastre o ano de abertura do MEI para ver os meses.");
}

export async function carregar() {
  const [anos, receitas, pagamentos] = await Promise.all([
    api.ler("mei_anos?select=*&order=ano"),
    api.ler("mei_receitas?select=*&order=ano,origem.desc"),
    api.ler("pagamentos?select=*&tipo=eq.das&order=competencia.desc"),
  ]);
  mostrarLimite(anos, receitas);
  mostrarDas(anos, pagamentos);
}
