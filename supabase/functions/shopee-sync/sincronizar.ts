import { buscarConversoes, type Credencial } from "./shopee.ts";
import { montarPedidos, type Pedido } from "./pedidos.ts";

// Relê sempre as últimas semanas, porque um pedido antigo ainda pode ser
// concluído ou cancelado. A Shopee só guarda cerca de 3 meses de relatório.
export const DIAS = 85;

export type Conta = Credencial & { id: string };
export type Banco = {
  salvarPedidos(pedidos: Pedido[]): Promise<void>;
  registrar(linha: { conta_id: string; ok: boolean; pedidos: number; erro: string | null }): Promise<void>;
};
export type Resultado = { conta: string; ok: boolean; pedidos: number; erro: string | null };

/** Contas com chave cadastrada. A segunda serve para a troca de titular. */
export function lerContas(env: Record<string, string | undefined>): Conta[] {
  const contas: Conta[] = [];
  for (const [id, sufixo] of [["shopee-1", ""], ["shopee-2", "_2"]]) {
    const appId = env[`SHOPEE_APP_ID${sufixo}`]?.trim();
    const segredo = env[`SHOPEE_SECRET${sufixo}`]?.trim();
    if (appId && segredo) contas.push({ id, appId, segredo });
    else if (appId || segredo) {
      throw new Error(`Falta SHOPEE_APP_ID${sufixo} ou SHOPEE_SECRET${sufixo}`);
    }
  }
  if (!contas.length) {
    // Só os nomes, nunca os valores: ajuda a achar erro de digitação.
    const nomes = Object.keys(env).filter((nome) => /shopee/i.test(nome));
    throw new Error(
      `Cadastre SHOPEE_APP_ID e SHOPEE_SECRET (encontrei: ${nomes.join(", ") || "nenhuma"})`,
    );
  }
  return contas;
}

/** Uma conta com erro não impede a outra; todo resultado vai para o diário. */
export async function sincronizar(
  contas: Conta[],
  banco: Banco,
  buscar: typeof fetch = fetch,
): Promise<Resultado[]> {
  const fim = Math.floor(Date.now() / 1000);
  const inicio = fim - DIAS * 24 * 60 * 60;
  const resultados: Resultado[] = [];

  for (const conta of contas) {
    const resultado: Resultado = { conta: conta.id, ok: true, pedidos: 0, erro: null };
    try {
      const conversoes = await buscarConversoes(conta, inicio, fim, buscar);
      const pedidos = montarPedidos(conta.id, conversoes);
      if (pedidos.length) await banco.salvarPedidos(pedidos);
      resultado.pedidos = pedidos.length;
    } catch (e) {
      resultado.ok = false;
      resultado.erro = e instanceof Error ? e.message : String(e);
    }
    await banco.registrar({
      conta_id: conta.id,
      ok: resultado.ok,
      pedidos: resultado.pedidos,
      erro: resultado.erro,
    });
    resultados.push(resultado);
  }
  return resultados;
}
