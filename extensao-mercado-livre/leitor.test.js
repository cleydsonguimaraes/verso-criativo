// Rodar: node --test extensao-mercado-livre/leitor.test.js (vendas inventadas)
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { montarPedidos, traduzirStatus, lerData } = require("./leitor.js");

const linha = (extra) => ({
  pedido: "1", data: "21/dez", nome: "Fita", loja: "Loja", quantidade: 1,
  valor: 10.1, comissao: 1.1, tipo: "Venda direta: 11%", status: "EM REVISÃO", motivo: "", ...extra,
});

test("descobre o ano, inclusive na virada", () => {
  assert.equal(lerData("21/dez", "2026-12-29"), "2026-12-21");
  assert.equal(lerData("21/dez", "2027-01-05"), "2026-12-21");
  assert.equal(lerData("5/jan", "2027-01-05"), "2027-01-05");
  assert.throws(() => lerData("ontem", "2027-01-05"), /não reconheço/);
});

test("traduz os status", () => {
  assert.deepEqual(
    ["EM REVISÃO", "RECUSADA", "APROVADA", "NÃO APROVADA", "OUTRA"].map(traduzirStatus),
    ["pendente", "cancelado", "concluido", "cancelado", "desconhecido"],
  );
});

test("junta os produtos do mesmo pedido e tira a comissão do recusado", () => {
  const pedidos = montarPedidos([
    linha({}),
    linha({ nome: "Cola", valor: 20.2, comissao: 2.2, status: "RECUSADA", motivo: "Conta vinculada" }),
    linha({ pedido: "2", status: "APROVADA" }),
  ], "2026-12-29");
  assert.equal(pedidos.length, 2);
  assert.equal(pedidos[0].produto, "Fita + Cola");
  assert.equal(pedidos[0].valor_venda, 30.3);
  assert.equal(pedidos[0].comissao, 1.1);
  assert.equal(pedidos[0].status, "pendente");
  assert.equal(pedidos[0].status_original, "EM REVISÃO / RECUSADA: Conta vinculada");
  assert.equal(pedidos[1].status, "concluido");
});
