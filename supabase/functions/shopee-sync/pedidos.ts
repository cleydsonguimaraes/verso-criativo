// Transforma as conversões da Shopee nas linhas da tabela `afiliado_pedidos`.
import type { ConversaoShopee } from "./shopee.ts";

export type Pedido = {
  conta_id: string;
  pedido_id: string;
  comprado_em: string;
  finalizado_em: string | null;
  status: "pendente" | "concluido" | "cancelado" | "desconhecido";
  status_original: string;
  produto: string;
  valor_venda: number;
  comissao: number;
  sub_id: string | null;
  itens: {
    id: string;
    nome: string;
    loja: string | null;
    quantidade: number;
    valor: number;
    comissao: number;
    // As duas partes da comissão: a paga pela Shopee e a extra, paga pelo vendedor.
    comissao_shopee: number;
    comissao_vendedor: number;
    fraude: string | null;
  }[];
  atualizado_em: string;
};

const STATUS: Record<string, Pedido["status"]> = {
  UNPAID: "pendente",
  PENDING: "pendente",
  COMPLETED: "concluido",
  CANCELLED: "cancelado",
};

function dinheiro(valor: string | null, campo: string): number {
  if (valor === null || valor === "") return 0;
  const numero = Number(valor);
  // Melhor parar do que gravar um valor errado no financeiro.
  if (!Number.isFinite(numero)) throw new Error(`Valor inesperado em ${campo}: "${valor}"`);
  return numero;
}

// Soma sem as sobras de ponto flutuante (0.1 + 0.2 = 0.30000000000000004).
const somar = (valores: number[]) =>
  Number(valores.reduce((total, v) => total + v, 0).toFixed(5));

const data = (segundos: number) => new Date(segundos * 1000).toISOString();

export function montarPedidos(contaId: string, conversoes: ConversaoShopee[]): Pedido[] {
  const agora = new Date().toISOString();
  const pedidos = new Map<string, Pedido>();

  for (const conversao of conversoes) {
    for (const ordem of conversao.orders) {
      const status = STATUS[ordem.orderStatus?.toUpperCase()] ?? "desconhecido";
      // Pedido cancelado não paga comissão.
      const comissao = (valor: string | null, campo: string) =>
        status === "cancelado" ? 0 : dinheiro(valor, campo);
      const itens = ordem.items.map((item) => ({
        id: String(item.itemId),
        nome: item.itemName,
        loja: item.shopName,
        quantidade: item.qty,
        valor: dinheiro(item.actualAmount, "actualAmount"),
        comissao: comissao(item.itemTotalCommission, "itemTotalCommission"),
        comissao_shopee: comissao(item.itemShopeeCommissionCapped, "itemShopeeCommissionCapped"),
        comissao_vendedor: comissao(item.itemSellerCommission, "itemSellerCommission"),
        fraude: item.fraudStatus,
      }));
      const fim = Math.max(0, ...ordem.items.map((item) => item.completeTime ?? 0));

      // O mesmo pedido pode vir dividido em mais de uma conversão.
      const anterior = pedidos.get(ordem.orderId);
      const todos = [...(anterior?.itens ?? []), ...itens];
      const finalizado = fim ? data(fim) : null;

      pedidos.set(ordem.orderId, {
        conta_id: contaId,
        pedido_id: ordem.orderId,
        comprado_em: anterior?.comprado_em ?? data(conversao.purchaseTime),
        finalizado_em: [anterior?.finalizado_em ?? null, finalizado]
          .filter((d) => d !== null).sort().at(-1) ?? null,
        status,
        status_original: ordem.orderStatus,
        produto: todos.map((item) => item.nome).join(" + "),
        valor_venda: somar(todos.map((item) => item.valor)),
        comissao: somar(todos.map((item) => item.comissao)),
        sub_id: conversao.utmContent || (anterior?.sub_id ?? null),
        itens: todos,
        atualizado_em: agora,
      });
    }
  }
  return [...pedidos.values()];
}
