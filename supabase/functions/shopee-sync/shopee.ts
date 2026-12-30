// Conversa com a API de afiliados da Shopee (GraphQL assinado com SHA-256).

export const ENDERECO = "https://open-api.affiliate.shopee.com.br/graphql";
const POR_PAGINA = 500;
const MAX_PAGINAS = 50;

export type Credencial = { appId: string; segredo: string };

export type ItemShopee = {
  itemId: number | string;
  itemName: string;
  shopName: string | null;
  qty: number;
  actualAmount: string | null;
  itemTotalCommission: string | null;
  itemShopeeCommissionCapped: string | null;
  itemSellerCommission: string | null;
  completeTime: number | null;
  fraudStatus: string | null;
};
export type ConversaoShopee = {
  purchaseTime: number;
  utmContent: string | null;
  orders: { orderId: string; orderStatus: string; items: ItemShopee[] }[];
};

async function sha256(texto: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function montarConsulta(inicio: number, fim: number, scrollId: string | null): string {
  const args = [
    `purchaseTimeStart: ${inicio}`,
    `purchaseTimeEnd: ${fim}`,
    `limit: ${POR_PAGINA}`,
  ];
  if (scrollId) args.push(`scrollId: ${JSON.stringify(scrollId)}`);
  return `{ conversionReport(${args.join(", ")}) {
    nodes {
      purchaseTime utmContent
      orders {
        orderId orderStatus
        items {
          itemId itemName shopName qty actualAmount
          itemTotalCommission itemShopeeCommissionCapped itemSellerCommission
          completeTime fraudStatus
        }
      }
    }
    pageInfo { hasNextPage scrollId }
  } }`;
}

async function consultar(credencial: Credencial, query: string, buscar: typeof fetch) {
  // A assinatura vale para este texto exato: enviar o mesmo `corpo` assinado.
  const corpo = JSON.stringify({ query });
  const agora = Math.floor(Date.now() / 1000);
  const assinatura = await sha256(credencial.appId + agora + corpo + credencial.segredo);

  const resposta = await buscar(ENDERECO, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization:
        `SHA256 Credential=${credencial.appId}, Timestamp=${agora}, Signature=${assinatura}`,
    },
    body: corpo,
    signal: AbortSignal.timeout(25_000),
  });
  if (!resposta.ok) throw new Error(`Shopee respondeu HTTP ${resposta.status}`);

  const json = await resposta.json();
  if (json.errors?.length) {
    const { message, extensions } = json.errors[0];
    throw new Error(
      `Shopee recusou a consulta (${extensions?.code ?? "sem código"}): ${
        extensions?.message ?? message
      }`,
    );
  }
  if (!json.data?.conversionReport) throw new Error("Shopee respondeu sem o relatório");
  return json.data.conversionReport;
}

/** Busca todas as conversões entre dois instantes (segundos Unix). */
export async function buscarConversoes(
  credencial: Credencial,
  inicio: number,
  fim: number,
  buscar: typeof fetch = fetch,
): Promise<ConversaoShopee[]> {
  const conversoes: ConversaoShopee[] = [];
  let scrollId: string | null = null;

  // O scrollId vence em 30 s, então lemos todas as páginas antes de gravar.
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const relatorio = await consultar(
      credencial,
      montarConsulta(inicio, fim, scrollId),
      buscar,
    );
    conversoes.push(...relatorio.nodes);
    if (!relatorio.pageInfo.hasNextPage) return conversoes;
    scrollId = relatorio.pageInfo.scrollId;
    if (!scrollId) throw new Error("Shopee indicou outra página, mas não enviou o scrollId");
  }
  throw new Error(`Mais de ${MAX_PAGINAS} páginas no relatório; diminua o período`);
}
