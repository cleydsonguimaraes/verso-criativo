// Rodar: node --test supabase/functions/shopee-sync/shopee-sync.test.ts
// Usa pedidos inventados; não acessa a Shopee nem o banco.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buscarConversoes } from "./shopee.ts";
import { montarPedidos, type Pedido } from "./pedidos.ts";
import { lerContas, sincronizar } from "./sincronizar.ts";

const item = (extra = {}) => ({
  itemId: 1, itemName: "Fita", shopName: "Loja", qty: 1, actualAmount: "10.10",
  itemTotalCommission: "0.10",
  itemShopeeCommissionCapped: "0.03", itemSellerCommission: "0.07", completeTime: null, fraudStatus: "UNVERIFIED", ...extra,
});
const conversao = (orderId: string, orderStatus: string, items = [item()]) => ({
  purchaseTime: 1_790_000_000, utmContent: "", orders: [{ orderId, orderStatus, items }],
});
const pagina = (nodes: unknown[], scrollId: string | null = null) =>
  Response.json({ data: { conversionReport: { nodes, pageInfo: { hasNextPage: !!scrollId, scrollId } } } });

// Shopee de mentira: responde as páginas em ordem e guarda o que recebeu.
function shopee(...respostas: Response[]) {
  const pedidos: { corpo: string; autorizacao: string }[] = [];
  const buscar = ((_url: string, init: RequestInit) => {
    pedidos.push({
      corpo: init.body as string,
      autorizacao: (init.headers as Record<string, string>).Authorization,
    });
    return Promise.resolve(respostas.shift()!);
  }) as unknown as typeof fetch;
  return { buscar, pedidos };
}
const credencial = { appId: "123", segredo: "abc" };

test("assina o corpo exato que envia", async () => {
  const falsa = shopee(pagina([]));
  await buscarConversoes(credencial, 1, 2, falsa.buscar);
  const { corpo, autorizacao } = falsa.pedidos[0];
  const [, tempo, assinatura] =
    autorizacao.match(/^SHA256 Credential=123, Timestamp=(\d+), Signature=([0-9a-f]{64})$/)!;
  assert.equal(assinatura, createHash("sha256").update(`123${tempo}${corpo}abc`).digest("hex"));
});

test("lê todas as páginas usando o scrollId", async () => {
  const falsa = shopee(
    pagina([conversao("A", "PENDING")], 'x"1'),
    pagina([conversao("B", "PENDING")]),
  );
  assert.equal((await buscarConversoes(credencial, 1, 2, falsa.buscar)).length, 2);
  assert.ok(!falsa.pedidos[0].corpo.includes("scrollId:"));
  assert.ok(JSON.parse(falsa.pedidos[1].corpo).query.includes('scrollId: "x\\"1"'));
});

test("mostra o erro da Shopee, que chega com HTTP 200", async () => {
  const falsa = shopee(Response.json({
    errors: [{ message: "error", extensions: { code: 10020, message: "Invalid Signature" } }],
  }));
  await assert.rejects(buscarConversoes(credencial, 1, 2, falsa.buscar), /10020.*Invalid Signature/);
});

test("junta os itens do pedido e traduz o status", () => {
  const [pedido] = montarPedidos("shopee-1", [
    conversao("A", "COMPLETED", [
      item({ completeTime: 1_790_100_000 }),
      item({ itemName: "Cola", actualAmount: "20.20", itemTotalCommission: "0.20" }),
    ]),
  ]);
  assert.equal(pedido.produto, "Fita + Cola");
  assert.equal(pedido.valor_venda, 30.3);
  assert.equal(pedido.comissao, 0.3);
  assert.equal(pedido.itens[0].comissao_shopee, 0.03);
  assert.equal(pedido.itens[0].comissao_vendedor, 0.07);
  assert.equal(pedido.status, "concluido");
  assert.equal(pedido.finalizado_em, new Date(1_790_100_000_000).toISOString());
});

test("soma o pedido que vem dividido em duas conversões", () => {
  const pedidos = montarPedidos("shopee-1", [conversao("A", "PENDING"), conversao("A", "PENDING")]);
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].valor_venda, 20.2);
});

test("cancelado não tem comissão e status novo fica visível", () => {
  const [cancelado, novo] = montarPedidos("shopee-1", [
    conversao("A", "CANCELLED"), conversao("B", "ALGO_NOVO"),
  ]);
  assert.equal(cancelado.comissao, 0);
  assert.equal(novo.status, "desconhecido");
  assert.equal(novo.status_original, "ALGO_NOVO");
});

test("recusa valor em formato inesperado", () => {
  assert.throws(
    () => montarPedidos("shopee-1", [conversao("A", "PENDING", [item({ actualAmount: "1.234,56" })])]),
    /Valor inesperado/,
  );
});

test("erro em uma conta vai para o diário e não impede a outra", async () => {
  const falsa = shopee(new Response("", { status: 500 }), pagina([conversao("A", "PENDING")]));
  const salvos: Pedido[] = [];
  const diario: { conta_id: string; ok: boolean }[] = [];
  await sincronizar(
    [{ id: "shopee-1", ...credencial }, { id: "shopee-2", ...credencial }],
    {
      salvarPedidos: (p) => (salvos.push(...p), Promise.resolve()),
      registrar: (l) => (diario.push(l), Promise.resolve()),
    },
    falsa.buscar,
  );
  assert.deepEqual(diario.map((l) => [l.conta_id, l.ok]), [["shopee-1", false], ["shopee-2", true]]);
  assert.deepEqual(salvos.map((p) => p.conta_id), ["shopee-2"]);
  // Nunca enviar pago_em, senão a sincronização apagaria a data lançada à mão.
  assert.ok(!("pago_em" in salvos[0]));
});

test("exige o par completo de chaves", () => {
  assert.throws(() => lerContas({}), /Cadastre.*nenhuma/);
  assert.throws(() => lerContas({ Shopee_Id: "valor-secreto" }), /^Error: Cadastre.*Shopee_Id\)$/);
  assert.throws(() => lerContas({ SHOPEE_APP_ID: "1" }), /Falta/);
  assert.equal(lerContas({ SHOPEE_APP_ID: "1", SHOPEE_SECRET: "s" }).length, 1);
});
