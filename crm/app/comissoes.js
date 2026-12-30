// Aba Comissões: Shopee e Mercado Livre, e o que já foi transferido para a empresa.
import * as api from "./api.js";
import {
  $, CAMPO_COMPROVANTE, PLATAFORMAS, abrirFormulario, acoes, botao, cartao, confirmar, contar, data, diaDe, diaHora,
  el, hoje, linha, mes, numero, preencher, reais, selo, somar, verComprovante,
} from "./tela.js";

const STATUS = { concluido: "Concluída", pendente: "Pendente", cancelado: "Cancelada", desconhecido: "A conferir" };
const POR_VEZ = 50;

let pedidos = [];
let visiveis = POR_VEZ;

function mostrarAtualizacoes(buscas, plataformaDe) {
  const horas = (instante) => (Date.now() - new Date(instante)) / 3_600_000;
  $("atualizacoes").replaceChildren(...buscas.map(({ conta_id, ultima_certa, erro }) => {
    const shopee = plataformaDe[conta_id] === "shopee";
    const atrasada = !ultima_certa || horas(ultima_certa) > (shopee ? 3 : 24 * 7);
    const partes = [`${PLATAFORMAS[plataformaDe[conta_id]]}: ${ultima_certa ? `atualizado em ${diaHora(ultima_certa)}` : "ainda não atualizou"}`];
    if (atrasada) {
      partes.push(shopee
        ? "A busca automática está atrasada"
        : "Para atualizar, abra a página de Métricas do Mercado Livre no Chrome com a extensão");
    }
    if (erro) partes.push(`Erro na última busca: ${erro}`);
    return el("p", { className: atrasada ? "atrasada" : "" }, partes.join(". "));
  }));
}

function mostrarResumo(shopee, ml) {
  const pagas = shopee.filter((f) => f.situacao === "paga");
  const proxima = shopee.find((f) => f.situacao !== "paga");
  const emRevisao = ml.filter((m) => m.situacao === "em_revisao");
  const recebidoShopee = somar(pagas, "liquido");
  const recebidoMl = somar(ml, "recebido");
  const aReceberShopee = somar(shopee, "liquido") - recebidoShopee;
  const aReceberMl = somar(ml, "a_receber");
  const pendente = somar(pedidos.filter((p) => p.status === "pendente" && p.plataforma === "shopee"), "comissao");

  $("resumo").replaceChildren(
    cartao("Já recebido", reais(recebidoShopee + recebidoMl),
      `Shopee ${reais(recebidoShopee)}`, `Mercado Livre ${reais(recebidoMl)}`),
    cartao("A receber", reais(aReceberShopee + aReceberMl),
      `Shopee ${reais(aReceberShopee)}`, `Mercado Livre ${reais(aReceberMl)}`),
    cartao("Próxima da Shopee", reais(proxima?.liquido ?? 0),
      proxima ? `Paga por volta de ${data(proxima.pagamento)}` : "Nenhuma fatura aberta",
      ...(pendente ? [`Fora ${reais(pendente)} em pedidos pendentes`] : [])),
    cartao("Próxima do Mercado Livre", reais(emRevisao[0]?.a_receber ?? 0),
      emRevisao[0] ? `Vendas de ${mes(emRevisao[0].mes)}, em revisão até ${data(emRevisao[0].revisao_ate)}` : "Nada em revisão"),
  );
}

function mostrarFaturas(shopee, ml) {
  const situacoes = { paga: ["Paga", "bom"], fechada: ["Fechada", "espera"], aberta: ["Aberta", "espera"] };
  preencher("faturas-shopee", shopee.toReversed().map((f) =>
    linha(data(f.pagamento), selo(...situacoes[f.situacao]), numero(f.pedidos), numero(reais(f.liquido)))), "Nenhuma fatura ainda.");
  preencher("faturas-ml", ml.toReversed().map((m) =>
    linha(el("td", { className: "mes" }, mes(m.mes)), m.situacao === "paga" ? selo("Paga", "bom") : selo(`Em revisão até ${data(m.revisao_ate)}`, "espera"),
      numero(m.vendas), numero(reais(m.total)))), "Nenhuma venda ainda.");
}

function mostrarPedidos() {
  const busca = $("busca").value.trim().toLowerCase().replace(/^#/, "");
  const plataforma = $("filtro-plataforma").value;
  const status = $("filtro-status").value;
  const achadas = pedidos.filter((v) =>
    (!plataforma || v.plataforma === plataforma) && (!status || v.status === status) &&
    (!busca || v.produto.toLowerCase().includes(busca) || v.pedido_id.toLowerCase().includes(busca)));

  const tipos = { concluido: "bom", cancelado: "ruim" };
  $("contagem").textContent = `${contar(achadas.length, "pedido", "pedidos")}, ${reais(somar(achadas, "comissao"))} em comissões antes de descontos`;
  preencher("pedidos", achadas.slice(0, visiveis).map((v) => linha(
    el("td", { className: "nome" }, v.produto, el("small", {}, `#${v.pedido_id}`)),
    diaDe(v.comprado_em),
    PLATAFORMAS[v.plataforma],
    selo(STATUS[v.status], tipos[v.status] ?? "espera"),
    numero(reais(v.valor_venda)),
    numero(reais(v.comissao)),
  )), "Nenhuma venda com esses filtros.");
  $("mais").hidden = achadas.length <= visiveis;
}

// Transferências: a comissão cai na conta de quem é o afiliado e depois vai para a empresa.

function mostrarTransferencias(contas, shopee, ml, transferencias) {
  const recebido = (conta) => (conta.plataforma === "shopee"
    ? somar(shopee.filter((f) => f.conta_id === conta.id && f.situacao === "paga"), "liquido")
    : somar(ml.filter((m) => m.conta_id === conta.id), "recebido"));
  const emUso = contas.filter((c) => recebido(c) > 0 || transferencias.some((t) => t.conta_id === c.id));
  const nome = nomesDasContas(contas);

  $("transferencias-resumo").replaceChildren(...emUso.map((c) => {
    const enviado = somar(transferencias.filter((t) => t.conta_id === c.id), "valor");
    return cartao(`Falta transferir, ${nome[c.id]}`, reais(Math.max(0, recebido(c) - enviado)),
      `Recebido ${reais(recebido(c))}`, `Transferido ${reais(enviado)}`);
  }));

  const editar = (atual) => abrirFormulario({
    titulo: atual ? "Editar transferência" : "Registrar transferência",
    valores: atual ?? { pago_em: hoje() },
    campos: [
      { nome: "conta_id", rotulo: "Comissão de", tipo: "opcoes", opcoes: contas.map((c) => [c.id, nome[c.id]]) },
      { nome: "valor", rotulo: "Valor", tipo: "valor" },
      { nome: "pago_em", rotulo: "Data da transferência", tipo: "data" },
      CAMPO_COMPROVANTE,
    ],
    salvar: async ({ arquivo, ...dados }) => {
      await api.comComprovante(arquivo, atual?.comprovante, (comprovante) =>
        api.salvar("pagamentos", { ...dados, tipo: "comissao", comprovante }, atual?.id));
      await carregar();
    },
  });
  $("nova-transferencia").onclick = () => editar();
  preencher("transferencias", transferencias.map((t) => linha(
    data(t.pago_em), nome[t.conta_id], numero(reais(t.valor)), verComprovante(t.comprovante),
    acoes(botao("Editar", () => editar(t)), botao("Excluir", async () => {
      if (!(await confirmar("Excluir a transferência?", `${nome[t.conta_id]}, ${reais(t.valor)}. O comprovante também é apagado.`, "Excluir"))) return;
      await api.apagar("pagamentos", t.id);
      if (t.comprovante) await api.apagarComprovante(t.comprovante);
      await carregar();
    }, { className: "perigo" })),
  )), "Nenhuma transferência registrada ainda.");
}

// Enquanto houver duas contas da Shopee (troca de titular), o número diferencia.
function nomesDasContas(contas) {
  return Object.fromEntries(contas.map((c) => [c.id,
    PLATAFORMAS[c.plataforma] + (c.plataforma === "shopee" && c.id !== "shopee-1" ? " (conta nova)" : "")]));
}

export async function carregar() {
  const [contas, shopee, ml, lidos, buscas, transferencias] = await Promise.all([
    api.ler("afiliado_contas?select=id,plataforma&order=id"),
    api.ler("shopee_faturas?select=*&order=pagamento,conta_id"),
    api.ler("mercado_livre_faturas?select=*&order=mes"),
    api.ler("afiliado_pedidos?select=conta_id,pedido_id,comprado_em,status,produto,valor_venda,comissao&order=comprado_em.desc,pedido_id"),
    api.ler("ultimas_sincronizacoes?select=*&order=conta_id"),
    api.ler("pagamentos?select=*&tipo=eq.comissao&order=pago_em.desc,id.desc"),
  ]);
  const plataformaDe = Object.fromEntries(contas.map((c) => [c.id, c.plataforma]));
  pedidos = lidos.map((p) => ({ ...p, plataforma: plataformaDe[p.conta_id] }));
  mostrarAtualizacoes(buscas, plataformaDe);
  mostrarResumo(shopee, ml);
  mostrarFaturas(shopee, ml);
  mostrarTransferencias(contas, shopee, ml, transferencias);
  mostrarPedidos();
}

for (const id of ["busca", "filtro-plataforma", "filtro-status"]) {
  $(id).addEventListener("input", () => {
    visiveis = POR_VEZ;
    mostrarPedidos();
  });
}
$("mais").addEventListener("click", () => {
  visiveis += POR_VEZ;
  mostrarPedidos();
});
