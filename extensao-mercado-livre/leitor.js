// Lê a tabela "Vendas" da página de Métricas e monta os pedidos para o CRM.
// Se o Mercado Livre mudar a página, é aqui que se ajusta.

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function traduzirStatus(texto) {
  const t = texto.toUpperCase();
  if (/RECUSAD|CANCELAD|DEVOLVID|NÃO/.test(t)) return "cancelado";
  if (/REVIS|PENDENTE/.test(t)) return "pendente";
  if (/APROVAD|PAG[AO]/.test(t)) return "concluido";
  return "desconhecido";
}

// A página mostra "21/dez", sem o ano. `hoje` ("2026-12-29") define qual é.
function lerData(texto, hoje) {
  const partes = texto.trim().toLowerCase().match(/^(\d{1,2})\/([a-zç]{3})/);
  const mes = partes ? MESES.indexOf(partes[2]) + 1 : 0;
  if (!mes) throw new Error(`Data que não reconheço: "${texto}"`);
  const diaMes = `${String(mes).padStart(2, "0")}-${partes[1].padStart(2, "0")}`;
  const ano = Number(hoje.slice(0, 4));
  return `${diaMes <= hoje.slice(5) ? ano : ano - 1}-${diaMes}`;
}

function lerDinheiro(celula) {
  const inteiro = celula?.querySelector(".andes-money-amount__fraction")?.textContent;
  const centavos = celula?.querySelector(".andes-money-amount__cents")?.textContent ?? "0";
  const valor = Number(`${inteiro?.replace(/\./g, "")}.${centavos}`);
  if (!Number.isFinite(valor)) throw new Error("Valor que não reconheço na tabela");
  return valor;
}

function lerLinhas(documento) {
  return [...documento.querySelectorAll("tr.sales-table-row")].map((linha) => {
    const texto = (seletor) => linha.querySelector(seletor)?.textContent.trim() ?? "";
    const [data, pedido] = [...linha.querySelectorAll(".sales-table-row__product-meta .andes-typography")]
      .map((e) => e.textContent.trim());
    if (!/^#\d+$/.test(pedido ?? "")) throw new Error("Venda sem número de pedido na tabela");
    return {
      pedido: pedido.slice(1),
      data,
      nome: texto(".cell-product__title"),
      loja: texto(".sales-table-row__store-name"),
      quantidade: parseInt(texto(".sales-table-row__sale > .andes-typography"), 10) || 1,
      valor: lerDinheiro(linha.querySelector(".sales-table-row__sale")),
      comissao: lerDinheiro(linha.querySelector(".sales-table-row__commission")),
      tipo: texto(".sales-table-row__commission > .andes-typography"),
      status: texto(".andes-badge__content"),
      motivo: texto(".sales-table-row__status > .andes-typography"),
    };
  });
}

/** Junta as linhas do mesmo pedido, que aparece uma vez por produto. */
function montarPedidos(linhas, hoje) {
  const grupos = new Map();
  for (const linha of linhas) {
    grupos.set(linha.pedido, [...(grupos.get(linha.pedido) ?? []), linha]);
  }
  const somar = (valores) => Math.round(valores.reduce((a, b) => a + b, 0) * 100) / 100;

  return [...grupos].map(([pedido, doPedido]) => {
    const itens = doPedido.map(({ pedido: _, data: __, ...item }) => ({
      ...item,
      status_original: item.status,
      status: traduzirStatus(item.status),
    }));
    // Com produtos em situações diferentes, vale a que ainda pode mudar.
    const status = ["pendente", "desconhecido", "concluido", "cancelado"]
      .find((s) => itens.some((item) => item.status === s));
    return {
      pedido_id: pedido,
      comprado_em: `${lerData(doPedido[0].data, hoje)}T12:00:00-03:00`,
      status,
      status_original: [...new Set(itens.map((i) => [i.status_original, i.motivo].filter(Boolean).join(": ")))].join(" / "),
      produto: itens.map((i) => i.nome).join(" + "),
      valor_venda: somar(itens.map((i) => i.valor)),
      // Venda recusada não paga comissão.
      comissao: somar(itens.filter((i) => i.status !== "cancelado").map((i) => i.comissao)),
      itens,
    };
  });
}

if (typeof module !== "undefined") module.exports = { montarPedidos, traduzirStatus, lerData };
